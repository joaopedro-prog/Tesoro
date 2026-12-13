'use client';

import * as React from 'react';
import {
  User,
  Settings,
  Moon,
  Sun,
  Shield,
  Tag,
  Save,
  CheckCircle2,
  Smartphone,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { ThemeToggle } from '@/components/ThemeToggle';
import { NotificationSettingsCard } from '@/components/settings/NotificationSettingsCard';
import { useFinance } from '@/lib/store/FinanceContext';
import { formatCurrency } from '@/lib/utils';

export default function ConfiguracoesPage() {
  const { categories, userProfile, goalTarget, updateUserProfile } = useFinance();
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [goal, setGoal] = React.useState('');
  const [isSaving, setIsSaving] = React.useState(false);
  const [isSaved, setIsSaved] = React.useState(false);

  React.useEffect(() => {
    if (userProfile) {
      setName(userProfile.fullName);
      setEmail(userProfile.email);
    }
  }, [userProfile]);

  React.useEffect(() => {
    setGoal(goalTarget > 0 ? String(goalTarget) : '');
  }, [goalTarget]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await updateUserProfile({
        fullName: name,
        goalTarget: Number(goal) || 0,
      });
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 2000);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AppShell>
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Configurações do Sistema
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Preferências do perfil, metas financeiras, categorias de despesas e status do PWA
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Profile & General Settings */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="w-4 h-4 text-emerald-500" />
                Perfil do Usuário & Metas
              </CardTitle>
              <CardDescription>
                Informações de exibição e objetivo de poupança patrimonial
              </CardDescription>
            </CardHeader>

            <form onSubmit={handleSave} className="space-y-4 pt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">
                    Nome Completo
                  </label>
                  <Input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">
                    E-mail
                  </label>
                  <Input
                    type="email"
                    value={email}
                    disabled
                    placeholder="Carregando..."
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">
                    Meta Anual de Poupança (R$)
                  </label>
                  <Input
                    type="number"
                    min="0"
                    placeholder="Ex: 50000"
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">
                    Moeda Padrão
                  </label>
                  <Input type="text" disabled value="Real Brasileiro (BRL - R$)" />
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-border/40">
                {isSaved ? (
                  <span className="text-xs font-semibold text-emerald-500 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    Alterações salvas com sucesso!
                  </span>
                ) : (
                  <span />
                )}

                <Button type="submit" variant="emerald" size="sm" disabled={isSaving}>
                  <Save className="w-4 h-4" />
                  <span>{isSaving ? 'Salvando...' : 'Salvar Alterações'}</span>
                </Button>
              </div>
            </form>
          </Card>

          {/* Notifications Management */}
          <NotificationSettingsCard />

          {/* Categories Management List */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-sky-500" />
                Categorias & Tetos Orçamentários
              </CardTitle>
              <CardDescription>
                Categorias ativas e limites de gastos mensais
              </CardDescription>
            </CardHeader>

            <div className="space-y-2 pt-2">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between p-3 rounded-xl border border-border/50 bg-secondary/20 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="font-semibold text-foreground">{cat.name}</span>
                  </div>

                  <div className="flex items-center gap-3">
                    {cat.budget_limit && (
                      <span className="text-muted-foreground">
                        Teto: {formatCurrency(cat.budget_limit)}
                      </span>
                    )}
                    <Badge variant={cat.type === 'income' ? 'success' : 'destructive'}>
                      {cat.type === 'income' ? 'Receita' : 'Despesa'}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Right Column: Theme & PWA Status */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Moon className="w-4 h-4 text-amber-400" />
                Aparência & Tema
              </CardTitle>
              <CardDescription>
                Alternador instantâneo sem recarregamento
              </CardDescription>
            </CardHeader>

            <div className="flex items-center justify-between pt-2">
              <div>
                <span className="text-sm font-semibold text-foreground block">
                  Modo Escuro / Claro
                </span>
                <span className="text-xs text-muted-foreground">
                  Alterne o contraste da interface
                </span>
              </div>
              <ThemeToggle />
            </div>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-emerald-500" />
                PWA & Offline Cache
              </CardTitle>
              <CardDescription>
                Status da instalação e Service Worker
              </CardDescription>
            </CardHeader>

            <div className="space-y-3 pt-2 text-xs">
              <div className="flex justify-between items-center py-1 border-b border-border/40">
                <span className="text-muted-foreground">Service Worker:</span>
                <Badge variant="success">Ativo (sw.js)</Badge>
              </div>

              <div className="flex justify-between items-center py-1 border-b border-border/40">
                <span className="text-muted-foreground">Manifest PWA:</span>
                <span className="font-medium text-foreground">manifest.json</span>
              </div>

              <div className="flex justify-between items-center py-1 border-b border-border/40">
                <span className="text-muted-foreground">Estratégia de Cache:</span>
                <span className="font-medium text-foreground">CacheFirst + NetworkFirst</span>
              </div>

              <div className="flex justify-between items-center py-1">
                <span className="text-muted-foreground">Versão do App:</span>
                <span className="font-bold text-foreground">1.0.0 (Release Candidate)</span>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
