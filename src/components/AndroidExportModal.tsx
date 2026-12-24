import React from 'react';
import { X, Smartphone, Download, ExternalLink } from 'lucide-react';

interface AndroidExportModalProps { onClose: () => void; }

export const AndroidExportModal: React.FC<AndroidExportModalProps> = ({ onClose }) => {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  return (
    <div onClick={onClose} className="game-modal fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs">
      <div onClick={e=>e.stopPropagation()} className="relative flex flex-col max-w-xl w-full rounded-xl border-2 border-emerald-700 bg-[#0a1114] p-4 overflow-y-auto">
        <div className="flex justify-between gap-3 items-center pb-3 border-b border-emerald-900">
          <h2 className="flex items-center gap-2 text-emerald-300 font-bold"><Smartphone size={20}/> MECHANICUS · ВЕБ ТА ANDROID</h2>
          <button type="button" onClick={onClose} aria-label="Закрити" className="p-1 text-slate-300"><X size={20}/></button>
        </div>
        <p className="my-3 text-sm text-slate-300">GitHub Actions збирає дві версії з одного вихідного коду. APK відкривається в альбомній орієнтації без Termux, з локальними ресурсами гри.</p>
        <a className="flex items-center gap-2 rounded border border-emerald-600 bg-emerald-950 px-3 py-2 text-emerald-200 font-bold" href="https://github.com/Skalagrimmo/Mechanicus/actions/workflows/web-android.yml" target="_blank" rel="noreferrer">
          <Download size={18}/> Переглянути збірки GitHub Actions <ExternalLink size={14}/>
        </a>
        <ul className="my-3 text-sm text-slate-300 space-y-1 list-disc list-inside">
          <li><strong>mechanicus-android-debug</strong> — APK для тестування.</li>
          <li><strong>mechanicus-web</strong> — статична веб-версія для HTTP-сервера.</li>
        </ul>
        <p className="text-xs text-slate-400">Android 6.0+ (API 23); для сучасної веб-графіки потрібен оновлений Android System WebView. Встановлення тестового APK може потребувати дозволу на встановлення з цього джерела.</p>
        <button type="button" onClick={onClose} className="self-end mt-3 rounded bg-emerald-700 px-4 py-2 text-sm text-white">ЗАКРИТИ</button>
      </div>
    </div>
  );
};
