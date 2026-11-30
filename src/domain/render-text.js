import {renderDefault} from './render-default.js'
import {findingLines, section, summary} from './render-shared.js'
import {renderVerbose} from './render-verbose.js'

export const renderFindings = graph => `${[
  ...section('findings', findingLines(graph.findings)),
  '',
  summary(graph.findings),
].join('\n')}\n`

export const renderText = (graph, options = {}) =>
  options.verbose === true
    ? renderVerbose(graph, options)
    : renderDefault(graph, options)
