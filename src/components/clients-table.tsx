"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { SearchIcon } from "lucide-react";

import { Input } from "@/components/ui/input";
import { SpotlightCard } from "@/components/ui/spotlight-card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ContractStatusBadge, ContractTypeBadge } from "@/components/status-badge";
import { PERIODICITY_LABELS, type ContractWithClient } from "@/lib/types";
import { formatCurrency, formatPhone, initials } from "@/lib/utils";

// "quitado" e "cancelado" não chegam mais aqui (filtrados já na query de
// clientes/page.tsx) — sem aba pra eles, ficaria sempre vazia.
type FilterTab = "todos" | "ativo" | "inadimplente";

const TABS: { value: FilterTab; label: string }[] = [
  { value: "todos", label: "Todos" },
  { value: "ativo", label: "Ativos" },
  { value: "inadimplente", label: "Inadimplentes" },
];

export function ClientsTable({ contracts }: { contracts: ContractWithClient[] }) {
  const [tab, setTab] = useState<FilterTab>("todos");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    // `q.replace(/\D/g, "")` fica vazio pra uma busca por nome (sem
    // dígitos) — sem este guard, `phone.includes("")` é sempre `true`
    // (string vazia é substring de qualquer coisa), e o `||` fazia a busca
    // "achar" todo mundo, não só quem batia com o nome digitado. Era
    // exatamente isso que fazia a pesquisa parecer quebrada.
    const qDigits = q.replace(/\D/g, "");
    return contracts.filter((contract) => {
      if (tab !== "todos" && contract.status !== tab) return false;
      if (!q) return true;
      return (
        contract.client.name.toLowerCase().includes(q) ||
        (qDigits.length > 0 && contract.client.phone.includes(qDigits)) ||
        (contract.description ?? "").toLowerCase().includes(q)
      );
    });
  }, [contracts, tab, query]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={tab} onValueChange={(v) => setTab(v as FilterTab)}>
          <TabsList>
            {TABS.map((item) => (
              <TabsTrigger key={item.value} value={item.value}>
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="relative sm:w-72">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome ou telefone..."
            className="pl-9"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <SpotlightCard className="py-10 text-center text-sm text-muted-foreground">
          Nenhum registro encontrado.
        </SpotlightCard>
      ) : (
        <>
          {/* Mobile/tablet: cards (sem colunas cortadas nem rolagem horizontal). */}
          <div className="flex flex-col gap-2 md:hidden">
            {filtered.map((contract) => (
              <div
                key={contract.id}
                className="rounded-xl border border-border bg-card p-3 text-sm transition-colors hover:bg-primary/8"
              >
                <Link href={`/clientes/${contract.client.id}`} className="flex min-w-0 items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-primary to-accent-cyan text-xs font-bold text-primary-foreground">
                    {initials(contract.client.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-foreground">{contract.client.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{formatPhone(contract.client.phone)}</p>
                  </div>
                  <ContractStatusBadge status={contract.status} />
                </Link>
                <Link
                  href={`/contracts/${contract.id}`}
                  className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground"
                >
                  <ContractTypeBadge type={contract.type} />
                  <span>{formatCurrency(contract.total_amount)}</span>
                  <span>{contract.installments_count}x</span>
                  <span>{PERIODICITY_LABELS[contract.periodicity]}</span>
                </Link>
              </div>
            ))}
          </div>

          {/* Desktop/tablet largo: tabela completa. */}
          <SpotlightCard className="hidden overflow-hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Telefone / WhatsApp</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Valor total</TableHead>
                  <TableHead>Parcelas</TableHead>
                  <TableHead>Periodicidade</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((contract) => (
                  <TableRow key={contract.id} className="cursor-pointer hover:bg-primary/8">
                    <TableCell>
                      <Link
                        href={`/clientes/${contract.client.id}`}
                        className="-mx-4 -my-3 flex items-center gap-3 px-4 py-3 font-medium text-foreground"
                      >
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-primary to-accent-cyan text-xs font-bold text-primary-foreground">
                          {initials(contract.client.name)}
                        </span>
                        {contract.client.name}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Link href={`/contracts/${contract.id}`} className="-mx-4 -my-3 block px-4 py-3">
                        {formatPhone(contract.client.phone)}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Link href={`/contracts/${contract.id}`} className="-mx-4 -my-3 block px-4 py-3">
                        <ContractTypeBadge type={contract.type} />
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Link href={`/contracts/${contract.id}`} className="-mx-4 -my-3 block px-4 py-3">
                        {formatCurrency(contract.total_amount)}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Link href={`/contracts/${contract.id}`} className="-mx-4 -my-3 block px-4 py-3">
                        {contract.installments_count}x
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Link href={`/contracts/${contract.id}`} className="-mx-4 -my-3 block px-4 py-3">
                        {PERIODICITY_LABELS[contract.periodicity]}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Link href={`/contracts/${contract.id}`} className="-mx-4 -my-3 block px-4 py-3">
                        <ContractStatusBadge status={contract.status} />
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </SpotlightCard>
        </>
      )}
    </div>
  );
}
