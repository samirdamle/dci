import { DciProvider } from '@samirdamle/dci-react';
import { useMemo, useRef } from 'react';
import { Outlet } from 'react-router';
import { useIsMobile } from '@/hooks/use-mobile';
import { useTheme } from '@/lib/theme-context';
import { CustomChat } from '@/playground/custom-chat';
import { FirstRunHint } from '@/playground/first-run-hint';
import { PlaygroundDrawer } from '@/playground/playground-drawer';
import { SelectModeBar } from '@/playground/select-mode-bar';
import { settingsToConfig, usePlayground } from '@/playground/settings-context';
import { CrmClientActions } from './client-actions';
import { DCI_CONFIG } from './dci-config';
import { NarrationControl } from './narration-control';

/**
 * CRM pages share one DCI instance, scoped to the page content (the sidebar
 * and top bar are navigation, not context). Theme and playground settings
 * flow into the config, which the provider applies with `dci.update()`.
 */
export function CrmLayout() {
  const main = useRef<HTMLDivElement>(null);
  const { theme } = useTheme();
  const { settings, tourOpen } = usePlayground();
  // On a phone the chat covers the page: it opens from the Select bar's Ask instead.
  const narrow = useIsMobile();
  const config = useMemo(() => {
    const live = settingsToConfig(settings);
    const chat = {
      ...DCI_CONFIG.chat,
      ...live.chat,
      ...(narrow ? { autoOpen: false as const } : {}),
    };
    return { ...DCI_CONFIG, ...live, theme, chat };
  }, [theme, settings, narrow]);
  return (
    <DciProvider config={config} root={main}>
      <CrmClientActions />
      <div ref={main} className="min-w-0 flex-1 p-6" data-testid="crm-content">
        <FirstRunHint />
        <Outlet />
      </div>
      {settings.chatUi === 'custom' && <CustomChat />}
      {!tourOpen && <SelectModeBar floating />}
      <NarrationControl rootRef={main} />
      <PlaygroundDrawer />
    </DciProvider>
  );
}
