import type { CompletionItem, Language, SuggestionKind, VocabularyPack } from '../types'
import { meta } from './meta'
import { parseSnippets } from '../snippets'
import { python } from '../python'
import raw from './snippets.txt?raw'

const items = (labels: string, kind: SuggestionKind): CompletionItem[] =>
  labels.split(/\s+/).filter(Boolean).map((label) => ({ label, kind }))

/**
 * LangGraph 1.x's graph API (langgraph.graph, langgraph.checkpoint.memory,
 * langgraph.types), always on in this track. Names checked against LangGraph 1.2.24.
 */
const langgraphPack: VocabularyPack = {
  name: 'langgraph',
  globals: [
    ...items('StateGraph MessagesState InMemorySaver Command TypedDict Annotated Literal BaseModel', 'class'),
    ...items('interrupt add_messages init_chat_model', 'function'),
    ...items('START END', 'variable'),
    ...items('langgraph langchain typing operator pydantic', 'module'),
  ],
  members: {
    // Builder, compiled graph and snapshot methods, offered after any other ".".
    '*': [
      ...items('add_node add_edge add_conditional_edges add_sequence compile', 'method'),
      ...items('invoke ainvoke stream astream batch get_state get_state_history update_state get_graph', 'method'),
      ...items('graph checkpoint memory types', 'module'),
      ...items('values next config content type', 'property'),
    ],
  },
}

/** LangGraph in Python: everything from the Python language, plus LangGraph's vocabulary. */
export const langgraph: Language = {
  ...python,
  ...meta,
  completion: { ...python.completion, packs: [...(python.completion?.packs ?? []), langgraphPack] },
  snippets: parseSnippets(raw),
}
