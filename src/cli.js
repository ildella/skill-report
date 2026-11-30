#!/usr/bin/env node
import {realpathSync} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import {fileURLToPath} from 'node:url'

import {Command} from 'commander'

import {
  SEVERITY, buildGraph, findSkill, focusGraph, initSet, projectSetPath,
  readSet, renderFindings, renderJson, renderMermaid, renderText,
  resolveSetPath, scanSkills,
} from './domain/index.js'
import {writeTextFile} from './libs/write-text.js'
import {
  isMmdcAvailable, renderMermaid as renderPngFile,
} from './ops/mermaid.js'

const DEFAULT_MERMAID = 'skill-report.mmd'

const HELP_AFTER = `
Set selection (highest precedence first):
  1. positional skill names
  2. --all
  3. --set <path>
  4. project-local .skill-report.json
  5. ~/.agents/known-skills.json
  6. every installed skill when no manifest exists

Exit codes:
  0  no fatal findings (warnings and info do not fail)
  1  at least one fatal finding

Findings (code — severity — meaning):
  orphan-project-doc  fatal         project doc unreached by any skill in the set
                                    (category orphan or unreached-in-set)
  set-skill-missing   fatal         a selected skill name is not installed
  missing-doc-target  warning/info  reference points at a missing project file
  broken-anchor       warning/info  markdown fragment matches no heading in target
  frontmatter-error   warning       skill frontmatter does not parse
  beyond-first-hop    info          files past the first reach level, by design
`

export const selectSet = (names, {all}, inventory, setPath) => {
  if (names.length > 0)
    return {setNames: [...new Set(names)], setStatus: 'override'}
  if (all === true)
    return {setNames: inventory.map(skill => skill.name), setStatus: 'all'}
  const set = readSet(setPath)
  if (set.status === 'missing')
    return {setNames: inventory.map(skill => skill.name), setStatus: 'all'}
  return {setNames: set.names, setStatus: 'manifest'}
}

const mermaidTarget = value => path.resolve(
  process.cwd(),
  typeof value === 'string' ? value : DEFAULT_MERMAID,
)

const pngOf = target => `${target.replace(/\.mmd$/u, '')}.png`

const writeMermaidFile = (graph, options) => {
  if (options.focus === undefined &&
      options.mermaid === undefined &&
      options.png !== true)
    return
  const target = mermaidTarget(options.mermaid)
  writeTextFile(target, renderMermaid(graph))
  return target
}

const pngNote = async (target, options) => {
  if (target === undefined || options.png !== true)
    return []
  if (!isMmdcAvailable())
    return [
      'png skipped: mmdc not found — run `npx @mermaid-js/mermaid-cli` ' +
      `or open ${target}`,
    ]
  const output = pngOf(target)
  try {
    await renderPngFile(target, output)
    return [`png: ${output}`]
  } catch (error) {
    return [`png failed: ${error.message}`]
  }
}

const writeSet = ({projectDir, homeDir, writePath}) => {
  const names = scanSkills({projectDir, homeDir}).map(skill => skill.name)
  const written = initSet(names, writePath)
  const noun = written.names.length === 1 ? 'skill' : 'skills'
  process.stdout.write(
    `skill set written: ${written.path}\n` +
    `${written.names.length} ${noun}\n`,
  )
  return 0
}

const contextOf = options => {
  const projectDir = process.cwd()
  const homeDir = os.homedir()
  const explicitPath = options.set === undefined
    ? undefined
    : path.resolve(projectDir, options.set)
  const setPath = explicitPath ?? resolveSetPath({projectDir, homeDir})
  const writePath = explicitPath ?? projectSetPath(projectDir)
  return {projectDir, homeDir, setPath, writePath}
}

const reportOf = ({projectDir, homeDir, names, options, setPath}) => {
  const inventory = scanSkills({projectDir, homeDir})
  const {setNames, setStatus} = selectSet(names, options, inventory, setPath)
  return {
    inventory,
    setStatus,
    report: buildGraph({projectDir, homeDir, setNames, inventory}),
  }
}

const focusDiagram = ({projectDir, homeDir, focus, inventory}) => {
  if (findSkill(inventory, focus) === null)
    throw new Error(`focus skill "${focus}" is not installed`)
  return focusGraph(buildGraph({
    projectDir, homeDir, setNames: [focus], inventory,
  }))
}

const outputOf = (report, {options, setPath, setStatus}) => {
  if (options.json === true)
    return renderJson({...report, setPath, setStatus, focus: options.focus})
  return options.findings === true
    ? renderFindings(report)
    : renderText(report, {
      setPath, setStatus, verbose: options.verbose === true,
    })
}

const exitCodeOf = report => report.findings
  .some(finding => finding.severity === SEVERITY.FATAL)
  ? 1
  : 0

const runReport = async (names, options) => {
  const context = contextOf(options)
  if (options.initSet === true)
    return writeSet(context)
  const {report, setStatus, inventory} = reportOf({...context, names, options})
  const diagram = options.focus === undefined
    ? report
    : focusDiagram({...context, focus: options.focus, inventory})
  const mermaidPath = writeMermaidFile(diagram, options)
  const mermaidNotes = mermaidPath === undefined
    ? []
    : [`mermaid: ${mermaidPath}`]
  const notes = [...mermaidNotes, ...await pngNote(mermaidPath, options)]
  const noteText = notes.map(note => `${note}\n`).join('')
  const rendered = outputOf(report, {
    options, setPath: context.setPath, setStatus,
  })
  process.stdout.write(options.json === true ? rendered : `${rendered}${noteText}`)
  if (options.json === true)
    process.stderr.write(noteText)
  return exitCodeOf(report)
}

export const configure = program => program
  .argument(
    '[skills...]',
    'override the selected set with these skill names (highest precedence)',
  )
  .option('--all', 'select every installed skill, ignoring manifests')
  .option(
    '--set <path>',
    'use this manifest instead of the project-local .skill-report.json',
  )
  .option(
    '--init-set',
    'write the project-local .skill-report.json from the installed ' +
    'inventory, then exit (--set changes the target)',
  )
  .option('--json', 'machine-readable JSON output')
  .option('--findings', 'print only the findings section and its summary')
  .option('--verbose', 'show the full inventory and per-file detail')
  .option(
    '--mermaid [path]',
    `write a mermaid flowchart (default ${DEFAULT_MERMAID})`,
  )
  .option(
    '--focus <skill>',
    'draw only this skill, its skill-chain closure and reached docs ' +
    '(implies --mermaid; findings and exit stay on the real set)',
  )
  .option(
    '--png',
    'also render a PNG with mmdc (implies --mermaid; snap binaries are ' +
    'staged through a non-hidden HOME directory)',
  )

export const buildProgram = () => configure(
  new Command()
    .name('skill-report')
    .description(
      'Report the chain skills → project docs → project files. Project docs ' +
      'are the markdown rule files in the project agents directory. Exits 1 ' +
      'on fatal findings.',
    )
    .addHelpText('after', HELP_AFTER)
    .showHelpAfterError()
    .action(async (names, options) => {
      process.exitCode = await runReport(names, options)
    }),
)

export const run = async (argv = process.argv) => {
  try {
    await buildProgram().parseAsync(argv)
  } catch (error) {
    process.stderr.write(`${error.message}\n`)
    process.exitCode = error.exitCode ?? 1
  }
  return process.exitCode ?? 0
}

const isDirectRun = invoked => {
  if (invoked === undefined)
    return false
  try {
    return realpathSync(invoked) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (isDirectRun(process.argv[1]))
  await run()
