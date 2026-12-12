-- ============================================================================
-- PROJETO MEU FINANCEIRO - DADOS INICIAIS E SEMENTE DO SISTEMA (SEED DATA)
-- File: supabase/seed.sql
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. CATEGORIAS PADRÃO DO SISTEMA (System Default Categories)
-- user_id = null, is_system_default = true
-- ----------------------------------------------------------------------------

-- Categorias Raiz de Receitas (Income Roots)
insert into public.categories (id, user_id, parent_id, name, type, icon, color, is_system_default)
values
  ('00000000-0000-0000-0001-000000000001', null, null, 'Salário & Remuneração', 'income', 'wallet', '#10B981', true),
  ('00000000-0000-0000-0001-000000000002', null, null, 'Investimentos & Rendimentos', 'income', 'trending-up', '#059669', true),
  ('00000000-0000-0000-0001-000000000003', null, null, 'Freelance & Serviços', 'income', 'briefcase', '#34D399', true),
  ('00000000-0000-0000-0001-000000000004', null, null, 'Outras Receitas', 'income', 'plus-circle', '#6EE7B7', true)
on conflict (user_id, parent_id, name) do nothing;

-- Subcategorias de Receitas (Income Children)
insert into public.categories (id, user_id, parent_id, name, type, icon, color, is_system_default)
values
  ('00000000-0000-0000-0001-000000000011', null, '00000000-0000-0000-0001-000000000001', 'Salário Mensal', 'income', 'cash', '#10B981', true),
  ('00000000-0000-0000-0001-000000000012', null, '00000000-0000-0000-0001-000000000001', '13º Salário', 'income', 'gift', '#10B981', true),
  ('00000000-0000-0000-0001-000000000013', null, '00000000-0000-0000-0001-000000000001', 'Férias', 'income', 'sun', '#10B981', true),
  ('00000000-0000-0000-0001-000000000014', null, '00000000-0000-0000-0001-000000000001', 'Bônus & PLR', 'income', 'award', '#10B981', true),

  ('00000000-0000-0000-0001-000000000021', null, '00000000-0000-0000-0001-000000000002', 'Dividendos & JCP', 'income', 'pie-chart', '#059669', true),
  ('00000000-0000-0000-0001-000000000022', null, '00000000-0000-0000-0001-000000000002', 'Renda Fixa & CDB', 'income', 'percent', '#059669', true),
  ('00000000-0000-0000-0001-000000000023', null, '00000000-0000-0000-0001-000000000002', 'Fundos Imobiliários', 'income', 'building', '#059669', true)
on conflict (user_id, parent_id, name) do nothing;

-- Categorias Raiz de Despesas (Expense Roots)
insert into public.categories (id, user_id, parent_id, name, type, icon, color, is_system_default)
values
  ('00000000-0000-0000-0002-000000000001', null, null, 'Alimentação', 'expense', 'utensils', '#EF4444', true),
  ('00000000-0000-0000-0002-000000000002', null, null, 'Moradia', 'expense', 'home', '#F97316', true),
  ('00000000-0000-0000-0002-000000000003', null, null, 'Transporte', 'expense', 'car', '#F59E0B', true),
  ('00000000-0000-0000-0002-000000000004', null, null, 'Saúde & Cuidados', 'expense', 'heart-pulse', '#EC4899', true),
  ('00000000-0000-0000-0002-000000000005', null, null, 'Educação', 'expense', 'graduation-cap', '#8B5CF6', true),
  ('00000000-0000-0000-0002-000000000006', null, null, 'Lazer & Entretenimento', 'expense', 'film', '#6366F1', true),
  ('00000000-0000-0000-0002-000000000007', null, null, 'Compras & Pessoal', 'expense', 'shopping-bag', '#3B82F6', true),
  ('00000000-0000-0000-0002-000000000008', null, null, 'Tarifas Bancárias', 'expense', 'percent', '#64748B', true),
  ('00000000-0000-0000-0002-000000000009', null, null, 'Outras Despesas', 'expense', 'minus-circle', '#94A3B8', true)
on conflict (user_id, parent_id, name) do nothing;

-- Subcategorias de Despesas (Expense Children)
insert into public.categories (id, user_id, parent_id, name, type, icon, color, is_system_default)
values
  -- Alimentação
  ('00000000-0000-0000-0002-000000000011', null, '00000000-0000-0000-0002-000000000001', 'Supermercado & Feira', 'expense', 'shopping-cart', '#EF4444', true),
  ('00000000-0000-0000-0002-000000000012', null, '00000000-0000-0000-0002-000000000001', 'Restaurantes & Bares', 'expense', 'coffee', '#EF4444', true),
  ('00000000-0000-0000-0002-000000000013', null, '00000000-0000-0000-0002-000000000001', 'Delivery & Lanches', 'expense', 'package', '#EF4444', true),

  -- Moradia
  ('00000000-0000-0000-0002-000000000021', null, '00000000-0000-0000-0002-000000000002', 'Aluguel & Condomínio', 'expense', 'key', '#F97316', true),
  ('00000000-0000-0000-0002-000000000022', null, '00000000-0000-0000-0002-000000000002', 'Energia Elétrica', 'expense', 'zap', '#F97316', true),
  ('00000000-0000-0000-0002-000000000023', null, '00000000-0000-0000-0002-000000000002', 'Água & Saneamento', 'expense', 'droplet', '#F97316', true),
  ('00000000-0000-0000-0002-000000000024', null, '00000000-0000-0000-0002-000000000002', 'Internet & Telefonia', 'expense', 'wifi', '#F97316', true),
  ('00000000-0000-0000-0002-000000000025', null, '00000000-0000-0000-0002-000000000002', 'Manutenção & Reparos', 'expense', 'tool', '#F97316', true),

  -- Transporte
  ('00000000-0000-0000-0002-000000000031', null, '00000000-0000-0000-0002-000000000003', 'Combustível', 'expense', 'fuel', '#F59E0B', true),
  ('00000000-0000-0000-0002-000000000032', null, '00000000-0000-0000-0002-000000000003', 'Transporte Público', 'expense', 'bus', '#F59E0B', true),
  ('00000000-0000-0000-0002-000000000033', null, '00000000-0000-0000-0002-000000000003', 'Aplicativos (Uber/99)', 'expense', 'navigation', '#F59E0B', true),
  ('00000000-0000-0000-0002-000000000034', null, '00000000-0000-0000-0002-000000000003', 'Estacionamento & Pedágio', 'expense', 'shield', '#F59E0B', true),
  ('00000000-0000-0000-0002-000000000035', null, '00000000-0000-0000-0002-000000000003', 'Manutenção Veicular', 'expense', 'settings', '#F59E0B', true),

  -- Saúde
  ('00000000-0000-0000-0002-000000000041', null, '00000000-0000-0000-0002-000000000004', 'Farmácia & Medicamentos', 'expense', 'activity', '#EC4899', true),
  ('00000000-0000-0000-0002-000000000042', null, '00000000-0000-0000-0002-000000000004', 'Consultas & Exames', 'expense', 'file-text', '#EC4899', true),
  ('00000000-0000-0000-0002-000000000043', null, '00000000-0000-0000-0002-000000000004', 'Plano de Saúde & Dental', 'expense', 'check-circle', '#EC4899', true),

  -- Educação
  ('00000000-0000-0000-0002-000000000051', null, '00000000-0000-0000-0002-000000000005', 'Cursos & Treinamentos', 'expense', 'book-open', '#8B5CF6', true),
  ('00000000-0000-0000-0002-000000000052', null, '00000000-0000-0000-0002-000000000005', 'Livros & Materiais', 'expense', 'bookmark', '#8B5CF6', true),
  ('00000000-0000-0000-0002-000000000053', null, '00000000-0000-0000-0002-000000000005', 'Faculdade / Escola', 'expense', 'award', '#8B5CF6', true),

  -- Lazer & Entretenimento
  ('00000000-0000-0000-0002-000000000061', null, '00000000-0000-0000-0002-000000000006', 'Cinema, Shows & Eventos', 'expense', 'film', '#6366F1', true),
  ('00000000-0000-0000-0002-000000000062', null, '00000000-0000-0000-0002-000000000006', 'Streaming & Assinaturas', 'expense', 'tv', '#6366F1', true),
  ('00000000-0000-0000-0002-000000000063', null, '00000000-0000-0000-0002-000000000006', 'Viagens & Passeios', 'expense', 'compass', '#6366F1', true),

  -- Compras & Pessoal
  ('00000000-0000-0000-0002-000000000071', null, '00000000-0000-0000-0002-000000000007', 'Vestuário & Acessórios', 'expense', 'tag', '#3B82F6', true),
  ('00000000-0000-0000-0002-000000000072', null, '00000000-0000-0000-0002-000000000007', 'Eletrônicos & Gadgets', 'expense', 'smartphone', '#3B82F6', true),
  ('00000000-0000-0000-0002-000000000073', null, '00000000-0000-0000-0002-000000000007', 'Cuidados Pessoais & Salão', 'expense', 'scissors', '#3B82F6', true),

  -- Tarifas Bancárias (Obrigatório para contabilidade estrita de transfer_fee)
  ('00000000-0000-0000-0002-000000000081', null, '00000000-0000-0000-0002-000000000008', 'Tarifas TED / Transferência', 'expense', 'dollar-sign', '#64748B', true),
  ('00000000-0000-0000-0002-000000000082', null, '00000000-0000-0000-0002-000000000008', 'IOF & Impostos Bancários', 'expense', 'file-minus', '#64748B', true),
  ('00000000-0000-0000-0002-000000000083', null, '00000000-0000-0000-0002-000000000008', 'Juros & Encargos', 'expense', 'alert-circle', '#64748B', true),
  ('00000000-0000-0000-0002-000000000084', null, '00000000-0000-0000-0002-000000000008', 'Anuidade de Cartão', 'expense', 'credit-card', '#64748B', true)
on conflict (user_id, parent_id, name) do nothing;
