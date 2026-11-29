import type { CompletionItem, Language, SuggestionKind, VocabularyPack } from '../types'
import { meta } from './meta'
import { parseSnippets } from '../snippets'
import { python } from '../python'
import raw from './snippets.txt?raw'

const items = (labels: string, kind: SuggestionKind): CompletionItem[] =>
  labels.split(/\s+/).filter(Boolean).map((label) => ({ label, kind }))

/**
 * LangChain 1.x for Python (langchain, langchain_core, langchain_text_splitters),
 * always on in this track. Names checked against LangChain 1.5.2's source.
 */
const langchainPack: VocabularyPack = {
  name: 'langchain',
  globals: [
    ...items('init_chat_model init_embeddings create_agent tool', 'function'),
    ...items('ChatPromptTemplate PromptTemplate MessagesPlaceholder StrOutputParser JsonOutputParser PydanticOutputParser', 'class'),
    ...items('RunnableParallel RunnablePassthrough RunnableLambda RunnableConfig', 'class'),
    ...items('Document InMemoryVectorStore RecursiveCharacterTextSplitter CharacterTextSplitter', 'class'),
    ...items('AIMessage HumanMessage SystemMessage ToolMessage AgentState BaseTool ToolRuntime', 'class'),
    ...items('BaseModel Field', 'class'),
    ...items('langchain langchain_core langchain_text_splitters pydantic', 'module'),
  ],
  members: {
    ChatPromptTemplate: items('from_template from_messages', 'method'),
    PromptTemplate: items('from_template', 'method'),
    // Model, chain, prompt, retriever, store and message methods, offered after any other ".".
    '*': [
      ...items(
        'invoke ainvoke stream astream batch abatch pipe with_structured_output bind_tools with_fallbacks with_retry with_config',
        'method',
      ),
      ...items('as_retriever add_documents add_texts similarity_search split_text split_documents create_documents format_messages', 'method'),
      ...items('agents chat_models embeddings tools messages prompts output_parsers runnables documents vectorstores', 'module'),
      ...items('content tool_calls page_content metadata', 'property'),
    ],
  },
}

/** LangChain in Python: everything from the Python language, plus LangChain's vocabulary. */
export const langchain: Language = {
  ...python,
  ...meta,
  completion: { ...python.completion, packs: [...(python.completion?.packs ?? []), langchainPack] },
  snippets: parseSnippets(raw),
}
