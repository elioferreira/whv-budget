# WHV Finance

App de planejamento financeiro para Working Holiday Visa (Nova Zelândia · 2027/2028).

## Funcionalidades

- **Início** — economia acumulada (NZD/BRL), meta e resumo do mês
- **Anotar** — registro rápido de gastos por categoria, com opção de dividir com amigos
- **Semanas** — ganhos por semana (hora, horas, holiday pay, imposto), gastos da semana e fechamento no mês
- **Gráficos** — evolução mensal e acumulada
- **Carteira** — conversão NZD→BRL, aplicações no Brasil (CDI) e acertos entre amigos

## Stack

Next.js 16 (App Router) · TypeScript · Tailwind CSS · Recharts · Supabase (Auth + Postgres) · Lucide Icons · Vitest

## Rodando localmente

```bash
npm install
cp .env.example .env.local   # preencha as variáveis do Supabase
npm run dev
