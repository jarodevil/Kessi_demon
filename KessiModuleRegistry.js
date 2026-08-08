// ═══════════════════════════════════════════════════════════════════════════
//  KESSI MODULE REGISTRY v14 "Odrodzenie Demon" — Live Module Inventory
//  Katalog wszystkich aktywnych modułów i narzędzi systemu Kessi.
//  Build: 2026-08-03 | Generation: 14
// ═══════════════════════════════════════════════════════════════════════════

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CORE_MODULES = [
    { name: 'KessiBridge', file: 'KessiBridge.js', category: 'runtime', status: 'active', note: 'Main orchestrator, routing, API, watchdog' },
    { name: 'KessiVision', file: 'KessiVision.js', category: 'runtime', status: 'active', note: 'Vision and image generation routing' },
    { name: 'KessiSearch', file: 'KessiSearch.js', category: 'runtime', status: 'active', note: 'Search, scraping and result shaping' },
    { name: 'KessiResourceManager', file: 'KessiResourceManager.js', category: 'runtime', status: 'active', note: 'Memory, skills, artifacts and usage logging' },
    { name: 'KessiIndexer', file: 'KessiIndexer.js', category: 'runtime', status: 'active', note: 'Indexing, summarization and knowledge maintenance' },
    { name: 'KessiJan', file: 'KessiJan.js', category: 'runtime', status: 'active', note: 'JAN integration layer and special-purpose orchestration' },
    { name: 'KessiTools', file: 'KessiTools.js', category: 'runtime', status: 'active', note: 'Unified tool definitions for function calling' }
];

const TOOL_MODULES = [
    { name: 'OpenClaw bridge', file: 'scripts/openclaw_mcp_bridge.js', category: 'tooling', status: 'isolated', note: 'Legacy delegation bridge for external sub-agent execution' },
    { name: 'Bypass MCP bridge', file: 'scripts/bypass_mcp_bridge.js', category: 'tooling', status: 'isolated', note: 'Media/vision sandbox bridge' },
    { name: 'Safe execute scripts', file: 'Skills/Kessi-SafeExecute.ps1', category: 'tooling', status: 'guarded', note: 'Guarded execution helpers' },
    { name: 'PWA editor', file: 'Projects/PWA_RAW_Editor/index.html', category: 'interface', status: 'active', note: 'Browser-based editor shell' }
];

const ISOLATED_DIRS = [
    { name: '.history', path: '.history', category: 'archive', status: 'isolated', note: 'Version snapshots and backup copies' },
    { name: 'history', path: 'history', category: 'archive', status: 'isolated', note: 'Session history and usage logs' },
    { name: 'history_backup', path: 'history_backup', category: 'archive', status: 'isolated', note: 'Legacy backups and recovered materials' },
    { name: 'System_Snapshot_Backup', path: 'System_Snapshot_Backup', category: 'archive', status: 'isolated', note: 'Recovered system snapshots' },
    { name: 'scratch', path: 'scratch', category: 'archive', status: 'isolated', note: 'Experimental probes and temporary tests' }
];

export function buildModuleInventory(projectRoot = __dirname) {
    const exists = (relPath) => fs.existsSync(path.join(projectRoot, relPath));

    const activeCore = CORE_MODULES.filter(module => exists(module.file)).map(module => ({
        ...module,
        path: module.file,
        active: true
    }));

    const toolModules = TOOL_MODULES.filter(module => exists(module.file)).map(module => ({
        ...module,
        path: module.file,
        active: module.status === 'active' || module.status === 'guarded'
    }));

    const isolatedLegacy = ISOLATED_DIRS.filter(dir => exists(dir.path)).map(dir => ({
        ...dir,
        path: dir.path,
        active: false
    }));

    return {
        generatedAt: new Date().toISOString(),
        activeCore,
        toolModules,
        isolatedLegacy,
        notes: [
            'UI shell remains intentionally unchanged.',
            'Core runtime is separated from isolated history and experimental modules.',
            'This inventory is used for runtime clarity and future architecture work.'
        ]
    };
}

export function formatModuleInventoryForPrompt(projectRoot = __dirname) {
    const inventory = buildModuleInventory(projectRoot);
    const sections = [];

    sections.push('## Active core runtime');
    inventory.activeCore.forEach(module => {
        sections.push(`- ${module.name}: ${module.note}`);
    });

    sections.push('');
    sections.push('## Guarded / optional tooling');
    inventory.toolModules.forEach(module => {
        sections.push(`- ${module.name}: ${module.note} [${module.status}]`);
    });

    sections.push('');
    sections.push('## Isolated or archival content');
    inventory.isolatedLegacy.forEach(item => {
        sections.push(`- ${item.name}: ${item.note}`);
    });

    return sections.join('\n');
}

export default buildModuleInventory;
