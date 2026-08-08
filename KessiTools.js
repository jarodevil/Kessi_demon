/**
 * KESSI TOOLS v14 "Odrodzenie Demon" — Unified Function Definitions
 * Standardized for Gemini / OpenAI / MCP native function calling.
 * Tools: executeCode · searchWeb · generateImage · readFiles · writeFiles
 *        storeArtifact · recallArtifact · delegateTask · memoryL4
 * Build: 2026-08-03 | Generation: 14
 */

export const KESSI_TOOLS_DEFINITION = [
    {
        name: "executeCode",
        description: "Wykonuje kod w języku JavaScript (Node.js), Python lub PowerShell w bezpiecznym środowisku.",
        parameters: {
            type: "object",
            properties: {
                language: { type: "string", enum: ["nodejs", "python", "powershell", "go", "rust"], description: "Język programowania." },
                code: { type: "string", description: "Kod do wykonania." }
            },
            required: ["language", "code"]
        }
    },
    {
        name: "searchWeb",
        description: "Przeszukuje internet w poszukiwaniu aktualnych informacji.",
        parameters: {
            type: "object",
            properties: {
                query: { type: "string", description: "Zapytanie do wyszukiwarki." }
            },
            required: ["query"]
        }
    },
    {
        name: "readFiles",
        description: "Odczytuje zawartość plików z dysku lokalnego.",
        parameters: {
            type: "object",
            properties: {
                paths: { type: "array", items: { type: "string" }, description: "Lista ścieżek do plików." }
            },
            required: ["paths"]
        }
    },
    {
        name: "writeFiles",
        description: "Zapisuje lub aktualizuje pliki na dysku.",
        parameters: {
            type: "object",
            properties: {
                files: {
                    type: "array",
                    items: {
                        type: "object",
                        properties: {
                            path: { type: "string" },
                            content: { type: "string" }
                        },
                        required: ["path", "content"]
                    }
                }
            },
            required: ["files"]
        }
    },
    {
        name: "delegateTask",
        description: "Deleguje złożone zadanie do specjalistycznego sub-agenta (A2A).",
        parameters: {
            type: "object",
            properties: {
                agentId: { type: "string", enum: ["analyst", "architect", "researcher", "coder"], description: "ID agenta." },
                prompt: { type: "string", description: "Instrukcja dla agenta." }
            },
            required: ["agentId", "prompt"]
        }
    },
    {
        name: "memoryStore",
        description: "Zapisuje ważną informację do pamięci długoterminowej (L4 - Firestore).",
        parameters: {
            type: "object",
            properties: {
                key: { type: "string", description: "Klucz/Kategoria informacji." },
                value: { type: "string", description: "Treść do zapamiętania." },
                importance: { type: "number", description: "Ważność 1-10." }
            },
            required: ["key", "value"]
        }
    },
    {
        name: "memoryRecall",
        description: "Pobiera informacje z pamięci długoterminowej na podstawie klucza lub zapytania.",
        parameters: {
            type: "object",
            properties: {
                query: { type: "string", description: "Słowa kluczowe do wyszukania w pamięci." }
            },
            required: ["query"]
        }
    },
    {
        name: "huggingfaceInference",
        description: "Wykonuje wnioskowanie (inference) przy użyciu modeli z HuggingFace (NLP, Vision, Translation).",
        parameters: {
            type: "object",
            properties: {
                model: { type: "string", description: "Nazwa modelu na HuggingFace (np. 'google/gemma-2-9b-it')." },
                inputs: { type: "string", description: "Dane wejściowe (tekst lub prompt)." },
                parameters: { type: "object", description: "Opcjonalne parametry modelu (temperature, max_new_tokens itp.)." }
            },
            required: ["model", "inputs"]
        }
    },
    {
        name: "storeArtifact",
        description: "Stores a structured artifact (code, analysis, schema) to avoid repeating complex tasks and save tokens.",
        parameters: {
            type: "object",
            properties: {
                name: { type: "string", description: "Unique name of the artifact." },
                type: { type: "string", description: "Category: 'code', 'analysis', 'schema', 'report'." },
                content: { type: "string", description: "The content to store." },
                metadata: { type: "object", description: "Optional metadata tags." }
            },
            required: ["name", "type", "content"]
        }
    },
    {
        name: "recallArtifact",
        description: "Recalls previously stored artifacts to reuse results and save tokens.",
        parameters: {
            type: "object",
            properties: {
                query: { type: "string", description: "Search query for artifact name or type." }
            },
            required: ["query"]
        }
    },
    {
        name: "indexResources",
        description: "Starts background indexing of local directories (Knowledge, history, docs) using local LLM to create a searchable catalog.",
        parameters: {
            type: "object",
            properties: {
                directories: {
                    type: "array",
                    items: { type: "string" },
                    description: "List of relative directories to index (default: ['Knowledge', 'history', 'docs'])."
                }
            }
        }
    }
];

export function getGeminiTools() {
    return KESSI_TOOLS_DEFINITION.map(tool => ({
        function_declarations: [tool]
    }));
}
