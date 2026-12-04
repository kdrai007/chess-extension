import React, { useMemo, useState } from 'react';
import { Copy, Download, FileCode2 } from 'lucide-react';
import type { ExtensionSettings } from '../types/chess';
import { generateExtensionBundle } from '../packager/extensionGenerator';

interface ExtensionCodeViewProps {
  settings: ExtensionSettings;
  onUpdateSettings: (patch: Partial<ExtensionSettings>) => void;
  onCopyText: (text: string, label: string) => void;
  onDownloadZip: () => void;
  isExporting: boolean;
}

export const ExtensionCodeView: React.FC<ExtensionCodeViewProps> = ({
  settings,
  onUpdateSettings,
  onCopyText,
  onDownloadZip,
  isExporting,
}) => {
  const files = useMemo(() => generateExtensionBundle(settings), [settings]);
  const [selectedPath, setSelectedPath] = useState<string>('extension/manifest.json');

  const activeFile = useMemo(
    () => files.find((f) => f.path === selectedPath) ?? files[0],
    [files, selectedPath]
  );

  const extensionFiles = files.filter((f) => f.group === 'extension');
  const nativeFiles = files.filter((f) => f.group === 'native-host');
  const docFiles = files.filter((f) => f.group === 'docs');

  return (
    <section
      aria-label="Manifest V3 Extension Code Inspector"
      className="flex-1 min-w-0 flex flex-col bg-[#F8F9FB] h-full overflow-hidden"
    >
      {/* Header Bar */}
      <div className="px-6 py-5 bg-[#FFFFFF] border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-lg font-semibold text-[#0F172A]">
            Manifest V3 Extension Bundle
          </h1>
          <p className="text-xs text-[#64748B]">
            Inspect generated Chrome Side Panel, service worker, DOM scanner, and native Stockfish files before exporting.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-[#475569]">
            <span className="whitespace-nowrap">Extension Name</span>
            <input
              type="text"
              value={settings.extensionName}
              onChange={(e) => onUpdateSettings({ extensionName: e.target.value })}
              className="w-36 px-2.5 py-1.5 text-xs text-[#0F172A] bg-[#F8F9FB] border border-[#D8DEE6] rounded-md focus:outline-none focus:border-[#1E40AF]"
            />
          </label>
          <button
            type="button"
            onClick={onDownloadZip}
            disabled={isExporting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D3A9A] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {isExporting ? 'Packaging...' : 'Download Ready ZIP'}
          </button>
        </div>
      </div>

      {/* Split Explorer & Code Pane */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        {/* Left File List */}
        <aside className="w-full md:w-64 shrink-0 bg-[#FFFFFF] border-b md:border-b-0 md:border-r border-[#E4E7EC] overflow-y-auto p-3 space-y-4">
          {(
            [
              { title: 'Chrome Extension (MV3)', items: extensionFiles },
              { title: 'Native Stockfish Host', items: nativeFiles },
              { title: 'Documentation', items: docFiles },
            ] as const
          ).map((section) => (
            <div key={section.title} className="space-y-1">
              <h2 className="px-2 text-[11px] font-semibold text-[#64748B]">
                {section.title}
              </h2>
              {section.items.map((file) => {
                const active = activeFile.path === file.path;
                const displayName = file.path.split('/').pop() || file.path;
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedPath(file.path)}
                    className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-left font-mono text-xs rounded-md transition-colors truncate cursor-pointer ${
                      active
                        ? 'bg-[#EFF4FF] text-[#1E40AF] font-medium'
                        : 'text-[#334155] hover:bg-[#F1F3F6]'
                    }`}
                  >
                    <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-75" />
                    <span className="truncate">{displayName}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </aside>

        {/* Right File Preview */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden bg-[#FFFFFF]">
          <div className="px-5 py-3 border-b border-[#E4E7EC] bg-[#F8F9FB] flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="font-mono text-xs font-semibold text-[#0F172A] truncate">
                {activeFile.path}
              </div>
              <p className="text-xs text-[#64748B] truncate mt-0.5">{activeFile.summary}</p>
            </div>
            <button
              type="button"
              onClick={() => onCopyText(activeFile.content, activeFile.path)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-[#FFFFFF] hover:bg-[#F1F3F6] border border-[#D8DEE6] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy File
            </button>
          </div>

          <div className="flex-1 overflow-auto p-5 bg-[#FFFFFF]">
            <pre className="font-mono text-xs leading-relaxed text-[#0F172A] whitespace-pre">
              <code>{activeFile.content}</code>
            </pre>
          </div>
        </div>
      </div>
    </section>
  );
};
