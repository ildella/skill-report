export {renderFindings, renderText} from './render-text.js'

export const renderJson = graph => `${JSON.stringify(graph, undefined, 2)}\n`
