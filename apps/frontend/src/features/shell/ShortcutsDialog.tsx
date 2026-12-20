import { Dialog } from '../../components/Dialog';
import { useTranslation } from '../../i18n';
import { modifierLabel, SHORTCUTS } from '../../platform/shortcuts';

/**
 * `?` — every shortcut in one place, from the same table the handler and the
 * Settings card read, so the dialog cannot list a key that does nothing.
 */
export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Dialog
      label={t('settings.shortcuts.title')}
      onClose={onClose}
      widthClassName="max-w-md"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[13px] font-semibold text-zinc-100">
          {t('settings.shortcuts.title')}
        </h2>
        <button
          type="button"
          data-autofocus
          onClick={onClose}
          className="rounded-lg border border-line px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-surface-hover"
        >
          {t('common.close')}
        </button>
      </div>
      <ul className="mt-3 divide-y divide-line rounded-xl border border-line">
        {SHORTCUTS.map((shortcut) => (
          <li
            key={shortcut.id}
            className="flex items-center justify-between gap-3 px-3 py-2.5"
          >
            <span className="text-[12px] text-zinc-300">
              {t(shortcut.labelKey)}
            </span>
            <span className="flex shrink-0 items-center gap-1" dir="ltr">
              {shortcut.keys.map((key) => (
                <kbd
                  key={key}
                  className="rounded border border-line bg-surface-hover px-1.5 py-0.5 font-mono text-[10px] text-zinc-300"
                >
                  {key === 'mod' ? modifierLabel() : key}
                </kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[11px] leading-relaxed text-zinc-500">
        {t('settings.shortcuts.dialogHint')}
      </p>
    </Dialog>
  );
}
