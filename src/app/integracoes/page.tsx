'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import {
  Building2,
  UploadCloud,
  RefreshCw,
  FileSpreadsheet,
  AlertCircle,
  Shield,
  Layers,
  Plus,
  CreditCard,
  Wallet,
  Trash2,
  CheckCircle2,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { useFinance } from '@/lib/store/FinanceContext';
import { formatCurrency, formatDate } from '@/lib/utils';

const PluggyConnect = dynamic(
  () => import('react-pluggy-connect').then((mod) => mod.PluggyConnect),
  { ssr: false }
);

export default function IntegracoesPage() {
  const {
    userProfile,
    accounts,
    cards,
    transactions,
    pluggyItems,
    isSyncing,
    syncError,
    syncMessage,
    syncPluggyItem,
    syncAllPluggyItems,
    removePluggyItem,
  } = useFinance();

  const [manualItemId, setManualItemId] = React.useState('');
  const [connectToken, setConnectToken] = React.useState<string | null>(null);
  const [isWidgetOpen, setIsWidgetOpen] = React.useState(false);
  const [isOpeningWidget, setIsOpeningWidget] = React.useState(false);
  const [localError, setLocalError] = React.useState<string | null>(null);

  const [selectedAccountId, setSelectedAccountId] = React.useState('');
  const [file, setFile] = React.useState<File | null>(null);
  const [isImporting, setIsImporting] = React.useState(false);
  const [importResult, setImportResult] = React.useState<{
    total: number;
    newCount: number;
    duplicates: number;
    reconciled: number;
    format: string;
  } | null>(null);

  React.useEffect(() => {
    if (!selectedAccountId && accounts.length > 0) {
      setSelectedAccountId(accounts[0].id);
    }
  }, [accounts, selectedAccountId]);

  const handleOpenPluggyWidget = async () => {
    setIsOpeningWidget(true);
    setLocalError(null);
    try {
      const res = await fetch('/api/integrations/pluggy/connect-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientUserId: userProfile?.id || undefined }),
      });
      const data = await res.json();
      if (!res.ok || !data.accessToken) {
        throw new Error(data.error || 'Não foi possível gerar o connectToken da Pluggy.');
      }
      if (data.isMock) {
        setLocalError(
          'Credenciais PLUGGY_CLIENT_ID / PLUGGY_CLIENT_SECRET não carregadas no servidor.'
        );
        return;
      }
      setConnectToken(data.accessToken);
      setIsWidgetOpen(true);
    } catch (err: any) {
      setLocalError(err.message || 'Erro ao iniciar Pluggy Connect Widget.');
    } finally {
      setIsOpeningWidget(false);
    }
  };

  const handlePluggySuccess = async (itemData: {
    item: { id: string; connector?: { name?: string } };
  }) => {
    setIsWidgetOpen(false);
    const itemId = itemData?.item?.id;
    const connectorName = itemData?.item?.connector?.name;
    if (itemId) {
      await syncPluggyItem(itemId, connectorName);
    }
  };

  const handleManualSync = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualItemId.trim();
    if (!trimmed) return;
    await syncPluggyItem(trimmed);
    setManualItemId('');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;

    setFile(f);
    setIsImporting(true);
    setLocalError(null);
    setImportResult(null);

    try {
      const ext = f.name.toLowerCase().endsWith('.ofx') ? 'ofx' : 'csv';
      const formData = new FormData();
      formData.append('file', f);
      formData.append('accountId', selectedAccountId || 'default');

      const res = await fetch(`/api/import/${ext}`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || `Falha ao processar arquivo ${ext.toUpperCase()}.`);
      }

      setImportResult({
        total: data.totalParsed ?? data.summary?.totalParsed ?? 0,
        newCount: data.summary?.newCount ?? data.newItems?.length ?? 0,
        duplicates: data.summary?.duplicatesCount ?? 0,
        reconciled: data.summary?.reconciliationCount ?? 0,
        format: ext.toUpperCase(),
      });
    } catch (err: any) {
      setLocalError(err.message || 'Erro ao importar extrato.');
    } finally {
      setIsImporting(false);
    }
  };

  const errorToDisplay = localError || syncError;

  return (
    <AppShell>
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Integrações & Open Finance
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Conexão direta via Pluggy Widget (contas, cartões e Pix) e importação de extratos OFX / CSV
          </p>
        </div>

        <div className="flex items-center gap-2">
          {pluggyItems.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={syncAllPluggyItems}
              disabled={isSyncing}
              className="gap-2"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Sincronizando...' : 'Atualizar Tudo'}</span>
            </Button>
          )}
          <Button
            variant="emerald"
            size="sm"
            onClick={handleOpenPluggyWidget}
            disabled={isOpeningWidget}
            className="gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>{isOpeningWidget ? 'Abrindo Widget...' : 'Conectar Banco (Pluggy)'}</span>
          </Button>
        </div>
      </div>

      {syncMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{syncMessage}</span>
        </div>
      )}

      {errorToDisplay && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorToDisplay}</span>
        </div>
      )}

      {isWidgetOpen && connectToken && (
        <PluggyConnect
          connectToken={connectToken}
          includeSandbox={false}
          onSuccess={handlePluggySuccess}
          onError={(err: any) => {
            setIsWidgetOpen(false);
            setLocalError(err?.message || 'Erro no widget da Pluggy.');
          }}
          onClose={() => setIsWidgetOpen(false)}
        />
      )}

      {/* Pluggy Open Finance Section */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
            <Building2 className="w-4 h-4 text-emerald-500" />
            Conexões Open Finance (Pluggy API)
          </h2>
          <Badge variant="success">API Pluggy Ativa</Badge>
        </div>

        {/* Manual Item ID Input */}
        <Card className="p-4">
          <form onSubmit={handleManualSync} className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
            <div className="flex-1">
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Já tem um Item ID da Pluggy? Cole aqui para sincronizar diretamente:
              </label>
              <Input
                placeholder="Ex: 92a35ff8-0196-4839-97bf-e5c1e1dcdc9f"
                value={manualItemId}
                onChange={(e) => setManualItemId(e.target.value)}
              />
            </div>
            <Button type="submit" variant="secondary" disabled={isSyncing || !manualItemId.trim()}>
              Sincronizar Item ID
            </Button>
          </form>
        </Card>

        {pluggyItems.length === 0 ? (
          <Card className="p-6 text-center space-y-2 border-dashed">
            <p className="text-sm font-medium text-foreground">
              Nenhum banco conectado ainda
            </p>
            <p className="text-xs text-muted-foreground max-w-lg mx-auto">
              Clique em <strong>&ldquo;Conectar Banco (Pluggy)&rdquo;</strong> acima para abrir o widget oficial, conectar seu banco e preencher automaticamente o Dashboard, Contas, Cartões e Transações (incluindo Pix).
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {pluggyItems.map((conn) => (
              <Card key={conn.itemId} hoverEffect className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-sm text-foreground">{conn.connectorName}</h3>
                    <span className="text-[11px] text-muted-foreground font-mono">
                      {conn.itemId.slice(0, 14)}...
                    </span>
                  </div>
                  <Badge variant="success">Conectado</Badge>
                </div>

                <div className="text-[11px] text-muted-foreground flex items-center justify-between">
                  <span>Contas sincronizadas:</span>
                  <span className="font-medium text-foreground">{conn.accountsCount}</span>
                </div>

                <div className="pt-2 border-t border-border/40 text-[11px] text-muted-foreground flex items-center justify-between">
                  <span>Último sync: {formatDate(conn.lastSyncAt.split('T')[0])}</span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => syncPluggyItem(conn.itemId, conn.connectorName)}
                      disabled={isSyncing}
                      title="Atualizar"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => removePluggyItem(conn.itemId)}
                      title="Remover"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}

        {/* Synced Accounts & Cards Summary */}
        {(accounts.length > 0 || cards.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
            {accounts.map((acc) => (
              <Card key={acc.id} className="p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Wallet className="w-4 h-4 text-emerald-500" />
                    <span className="text-sm font-semibold text-foreground">{acc.name}</span>
                  </div>
                  <Badge variant="info">{acc.type}</Badge>
                </div>
                <div className="text-xl font-bold text-foreground">
                  {formatCurrency(acc.current_balance)}
                </div>
              </Card>
            ))}
            {cards.map((card) => (
              <Card key={card.id} className="p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-violet-500" />
                    <span className="text-sm font-semibold text-foreground">{card.name}</span>
                  </div>
                  <Badge variant="warning">Cartão</Badge>
                </div>
                <div className="text-xs text-muted-foreground">
                  Limite disponível: {formatCurrency(card.available_limit || 0)} / {formatCurrency(card.credit_limit)}
                </div>
              </Card>
            ))}
          </div>
        )}

        {transactions.length > 0 && (
          <div className="text-xs text-muted-foreground">
            Total de {transactions.length} transação(ões) carregada(s) no aplicativo (veja todas com filtro de Pix em{' '}
            <a href="/transacoes" className="text-primary underline font-medium">
              Transações
            </a>
            ).
          </div>
        )}
      </section>

      {/* Manual Statement Import Wizard (OFX / CSV) */}
      <section className="space-y-4 pt-4">
        <div>
          <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-sky-500" />
            Importação Manual de Extratos (OFX & CSV)
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Ingestão idempotente com detecção de delimitadores brasileiros e motor de deduplicação em 3 níveis
          </p>
        </div>

        <Card className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Conta de Destino
              </label>
              <select
                className="w-full h-10 rounded-xl border border-input bg-card px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                value={selectedAccountId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
              >
                {accounts.length === 0 ? (
                  <option value="default">Conta Padrão</option>
                ) : (
                  accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Regras de Deduplicação
              </label>
              <div className="h-10 rounded-xl bg-secondary/50 border border-border/50 px-3 flex items-center text-xs text-muted-foreground gap-2">
                <Shield className="w-4 h-4 text-emerald-500" />
                <span>Nível 1 (FITID) + Nível 2 (Hash) + Nível 3 (Fuzzy ±3d)</span>
              </div>
            </div>
          </div>

          {/* Drag & Drop Zone */}
          <div className="border-2 border-dashed border-border/80 hover:border-primary/60 rounded-2xl p-8 text-center transition-colors bg-secondary/10 flex flex-col items-center justify-center cursor-pointer relative">
            <input
              type="file"
              accept=".ofx,.csv"
              onChange={handleFileChange}
              disabled={isImporting}
              className="absolute inset-0 opacity-0 cursor-pointer"
            />
            <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-3">
              <UploadCloud className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-semibold text-foreground">
              {isImporting
                ? 'Processando extrato...'
                : file
                  ? file.name
                  : 'Arraste ou selecione seu arquivo OFX ou CSV'}
            </h4>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm">
              Compatível com Nubank, Itaú, Bradesco, Banco do Brasil e Inter. Detecção automática de cabeçalhos e charset UTF-8 / CP1252.
            </p>
          </div>

          {importResult && (
            <div className="p-4 rounded-xl bg-secondary/40 border border-border/50 space-y-3 animate-in fade-in">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5 text-foreground">
                  <Layers className="w-4 h-4 text-emerald-500" />
                  Resultado da Conciliação ({importResult.format}):
                </span>
                <span className="text-muted-foreground">{importResult.total} registros processados</span>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                  <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                    +{importResult.newCount}
                  </div>
                  <div className="text-[10px] text-muted-foreground font-medium">Novos Lançamentos</div>
                </div>

                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20">
                  <div className="text-lg font-bold text-rose-600 dark:text-rose-400">
                    {importResult.duplicates}
                  </div>
                  <div className="text-[10px] text-muted-foreground font-medium">Duplicatas Descartadas</div>
                </div>

                <div className="p-2.5 rounded-lg bg-sky-500/10 border border-sky-500/20">
                  <div className="text-lg font-bold text-sky-600 dark:text-sky-400">
                    {importResult.reconciled}
                  </div>
                  <div className="text-[10px] text-muted-foreground font-medium">Conciliados (Fuzzy)</div>
                </div>
              </div>
            </div>
          )}
        </Card>
      </section>
    </AppShell>
  );
}
