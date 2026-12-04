import React, { useMemo } from 'react';
import { Check, Copy, Download, Terminal } from 'lucide-react';
import type { ExtensionSettings, HostOs } from '../types/chess';
import { OS_STOCKFISH_PRESETS } from '../data/webpageFixtures';
import { generateExtensionBundle } from '../packager/extensionGenerator';

interface NativeHostViewProps {
  settings: ExtensionSettings;
  onUpdateSettings: (patch: Partial<ExtensionSettings>) => void;
  onCopyText: (text: string, label: string) => void;
  onDownloadZip: () => void;
  isExporting: boolean;
}

export const NativeHostView: React.FC<NativeHostViewProps> = ({
  settings,
  onUpdateSettings,
  onCopyText,
  onDownloadZip,
  isExporting,
}) => {
  const files = useMemo(() => generateExtensionBundle(settings), [settings]);

  const hostManifestFile = files.find((f) => f.path.endsWith('.json') && f.group === 'native-host');
  const installScriptFile = files.find((f) =>
    settings.hostOs === 'windows'
      ? f.path.endsWith('install_windows.bat')
      : f.path.endsWith('install_macos_linux.sh')
  );

  const handleOsSelect = (os: HostOs) => {
    onUpdateSettings({
      hostOs: os,
      stockfishPath: OS_STOCKFISH_PRESETS[os],
    });
  };

  const installCommand =
    settings.hostOs === 'windows'
      ? `native-host\\install_windows.bat ${settings.extensionId}`
      : `bash native-host/install_macos_linux.sh ${settings.extensionId}`;

  const stockfishInstallCmd =
    settings.hostOs === 'macos'
      ? 'brew install stockfish'
      : settings.hostOs === 'linux'
        ? 'sudo apt update && sudo apt install stockfish'
        : 'Download stockfish-windows-x86-64-avx2.exe from stockfishchess.org';

  return (
    <section
      aria-label="Native Stockfish Host Configuration"
      className="flex-1 min-w-0 overflow-y-auto bg-[#F8F9FB] p-6 lg:p-8"
    >
      <div className="max-w-3xl mx-auto space-y-8">
        {/* Intro Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E7EC] pb-5">
          <div className="space-y-1">
            <h1 className="font-display text-xl font-semibold text-[#0F172A]">
              Native Stockfish UCI Bridge Setup
            </h1>
            <p className="text-sm text-[#64748B] max-w-xl">
              Chrome extensions communicate with local Stockfish binaries through Chrome Native Messaging. Configure your OS path and Extension ID below—your ZIP download updates automatically.
            </p>
          </div>

          <button
            type="button"
            onClick={onDownloadZip}
            disabled={isExporting}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D3A9A] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {isExporting ? 'Packaging...' : 'Download Configured ZIP'}
          </button>
        </div>

        {/* Live Host Configuration Form */}
        <div className="bg-[#FFFFFF] border border-[#E4E7EC] rounded-lg p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#0F172A]">
                01. Target Environment &amp; Extension ID
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Values entered here are written directly into your host manifest and Python UCI bridge.
              </p>
            </div>

            <div className="inline-flex p-1 bg-[#EAECEF] rounded-md">
              {(
                [
                  { id: 'macos', label: 'macOS' },
                  { id: 'linux', label: 'Linux' },
                  { id: 'windows', label: 'Windows' },
                ] as const
              ).map((os) => (
                <button
                  key={os.id}
                  type="button"
                  onClick={() => handleOsSelect(os.id)}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                    settings.hostOs === os.id
                      ? 'bg-[#FFFFFF] text-[#0F172A] shadow-xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {os.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="block text-xs font-medium text-[#334155]">
                Native Messaging Host Name
              </span>
              <input
                type="text"
                value={settings.hostName}
                onChange={(e) => onUpdateSettings({ hostName: e.target.value })}
                className="w-full px-3 py-2 font-mono text-xs text-[#0F172A] bg-[#F8F9FB] border border-[#D8DEE6] rounded-md focus:outline-none focus:border-[#1E40AF]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="block text-xs font-medium text-[#334155]">
                Unpacked Chrome Extension ID
              </span>
              <input
                type="text"
                value={settings.extensionId}
                onChange={(e) => onUpdateSettings({ extensionId: e.target.value })}
                placeholder="32-char ID from chrome://extensions"
                className="w-full px-3 py-2 font-mono text-xs text-[#0F172A] bg-[#F8F9FB] border border-[#D8DEE6] rounded-md focus:outline-none focus:border-[#1E40AF]"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="block text-xs font-medium text-[#334155]">
              Local Stockfish Binary Path
            </span>
            <input
              type="text"
              value={settings.stockfishPath}
              onChange={(e) => onUpdateSettings({ stockfishPath: e.target.value })}
              className="w-full px-3 py-2 font-mono text-xs text-[#0F172A] bg-[#F8F9FB] border border-[#D8DEE6] rounded-md focus:outline-none focus:border-[#1E40AF]"
            />
          </label>
        </div>

        {/* 4-Step Installation Walkthrough */}
        <div className="bg-[#FFFFFF] border border-[#E4E7EC] rounded-lg p-6 space-y-5">
          <h2 className="font-display text-sm font-semibold text-[#0F172A]">
            02. Installation Checklist
          </h2>

          <ol className="divide-y divide-[#EEF0F4]">
            <li className="py-3.5 first:pt-0 flex items-start gap-3">
              <span className="w-5 h-5 rounded-full bg-[#EFF4FF] text-[#1E40AF] font-mono text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <div className="space-y-1 min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#0F172A]">
                  Install native Stockfish on your machine
                </p>
                <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#F8F9FB] border border-[#E4E7EC] rounded font-mono text-xs text-[#334155]">
                  <span className="truncate">{stockfishInstallCmd}</span>
                  <button
                    type="button"
                    onClick={() => onCopyText(stockfishInstallCmd, 'Install command')}
                    className="text-[#1E40AF] hover:underline shrink-0 cursor-pointer"
                  >
                    Copy
                  </button>
                </div>
              </div>
            </li>

            <li className="py-3.5 flex items-start gap-3">
              <span className="w-5 h-5 rounded-full bg-[#EFF4FF] text-[#1E40AF] font-mono text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#0F172A]">
                  Extract permanently &amp; load unpacked in Chrome
                </p>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Extract the ZIP into a permanent folder in your home directory (e.g. <code className="font-mono text-[#0F172A]">~/gambitlens</code>, never <code className="font-mono text-[#0F172A]">/tmp</code>). Open <code className="font-mono text-[#0F172A]">chrome://extensions</code>, enable Developer Mode, click <strong>Load unpacked</strong>, and select that extracted folder containing <code className="font-mono text-[#0F172A]">manifest.json</code>.
                </p>
              </div>
            </li>

            <li className="py-3.5 flex items-start gap-3">
              <span className="w-5 h-5 rounded-full bg-[#EFF4FF] text-[#1E40AF] font-mono text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
              <div className="space-y-1 min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#0F172A]">
                  Register the Native Messaging Host manifest
                </p>
                <p className="text-xs text-[#64748B]">
                  Run inside the extracted folder with your 32-character Extension ID from Chrome (the script also fixes Linux file permissions automatically):
                </p>
                <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#F8F9FB] border border-[#E4E7EC] rounded font-mono text-xs text-[#334155]">
                  <span className="inline-flex items-center gap-2 truncate">
                    <Terminal className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                    {installCommand}
                  </span>
                  <button
                    type="button"
                    onClick={() => onCopyText(installCommand, 'Registration command')}
                    className="text-[#1E40AF] hover:underline shrink-0 cursor-pointer"
                  >
                    Copy
                  </button>
                </div>
              </div>
            </li>

            <li className="py-3.5 last:pb-0 flex items-start gap-3">
              <span className="w-5 h-5 rounded-full bg-[#ECFDF3] text-[#15803D] flex items-center justify-center shrink-0 mt-0.5">
                <Check className="w-3.5 h-3.5" />
              </span>
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#0F172A]">
                  Reload &amp; Open Side Panel
                </p>
                <p className="text-xs text-[#64748B]">
                  Click the reload icon on {settings.extensionName} in <code className="font-mono text-[#0F172A]">chrome://extensions</code>, open the Side Panel on Lichess or Chess.com, and click <strong>Test Native Host</strong> or press <code className="font-mono text-[#0F172A]">Alt+Shift+S</code>.
                </p>
              </div>
            </li>
          </ol>
        </div>

        {/* Live Generated Host Manifest + Installer Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {hostManifestFile && (
            <div className="bg-[#FFFFFF] border border-[#E4E7EC] rounded-lg overflow-hidden flex flex-col">
              <div className="px-4 py-2.5 bg-[#F8F9FB] border-b border-[#E4E7EC] flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-medium text-[#0F172A] truncate">
                  {hostManifestFile.path}
                </span>
                <button
                  type="button"
                  onClick={() => onCopyText(hostManifestFile.content, hostManifestFile.path)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1E40AF] hover:underline shrink-0 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  Copy
                </button>
              </div>
              <pre className="p-4 font-mono text-[11px] leading-relaxed text-[#0F172A] overflow-x-auto flex-1">
                <code>{hostManifestFile.content}</code>
              </pre>
            </div>
          )}

          {installScriptFile && (
            <div className="bg-[#FFFFFF] border border-[#E4E7EC] rounded-lg overflow-hidden flex flex-col">
              <div className="px-4 py-2.5 bg-[#F8F9FB] border-b border-[#E4E7EC] flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-medium text-[#0F172A] truncate">
                  {installScriptFile.path}
                </span>
                <button
                  type="button"
                  onClick={() => onCopyText(installScriptFile.content, installScriptFile.path)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1E40AF] hover:underline shrink-0 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  Copy
                </button>
              </div>
              <pre className="p-4 font-mono text-[11px] leading-relaxed text-[#0F172A] overflow-x-auto max-h-64 flex-1">
                <code>{installScriptFile.content}</code>
              </pre>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
