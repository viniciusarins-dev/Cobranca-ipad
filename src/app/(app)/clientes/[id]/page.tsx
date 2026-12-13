import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, BanknoteIcon, CalendarCheck2Icon, ReceiptIcon } from "lucide-react";

import { ClientDetailsCard } from "@/components/client-details-card";
import { ContractStatusBadge, ContractTypeBadge } from "@/components/status-badge";
import { CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SpotlightCard } from "@/components/ui/spotlight-card";
import { getClientDocumentSignedUrl } from "@/lib/client-documents";
import { calculateOnTimePaymentRate, roundCents } from "@/lib/financial-rules";
import { createClient } from "@/lib/supabase/server";
import { PAYMENT_METHOD_LABELS, PERIODICITY_LABELS, type Client, type Contract, type Installment, type Payment } from "@/lib/types";
import { cn, formatCurrency, formatDate, formatDateTime, formatPhone, initials } from "@/lib/utils";

export const dynamic = "force-dynamic";

type ContractWithInstallments = Contract & { installments: Installment[] };

function contractLabel(contract: Contract): string {
  const kind = contract.type === "emprestimo" ? "Empréstimo" : "Venda";
  return `${kind} de ${formatCurrency(contract.total_amount)}`;
}

export default async function ClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  // As três consultas só dependem do `id` da URL — disparadas juntas, numa
  // única rodada de ida-e-volta ao banco.
  const [{ data: clientData, error: clientError }, { data: contractsData }, { data: paymentsData }] =
    await Promise.all([
      supabase.from("clients").select("*").eq("id", id).single(),
      supabase
        .from("contracts")
        .select("*, installments(*)")
        .eq("client_id", id)
        .order("created_at", { ascending: false }),
      supabase.from("payments").select("*").eq("client_id", id).order("paid_at", { ascending: false }),
    ]);

  if (clientError || !clientData) {
    notFound();
  }

  const client = clientData as Client;
  const contracts = (contractsData ?? []) as ContractWithInstallments[];
  const payments = (paymentsData ?? []) as Payment[];

  // Contratos cancelados nunca contam pra taxa de pontualidade nem pro
  // total emprestado — mesma convenção usada em qualquer outro indicador
  // agregado do app (ex.: "Em aberto" na Visão Geral).
  const nonCancelledContracts = contracts.filter((contract) => contract.status !== "cancelado");
  const installmentsForRate = nonCancelledContracts.flatMap((contract) =>
    contract.installments.map((installment) => ({
      dueDate: installment.due_date,
      status: installment.status,
      paidAt: installment.paid_at,
    })),
  );
  const { dueCount, onTimeCount, ratePercent } = calculateOnTimePaymentRate(installmentsForRate);

  // Valor original emprestado/vendido (antes do juros/markup) — soma de
  // `principal_amount`, nunca `total_amount` (que já inclui o juros).
  const totalLent = roundCents(
    nonCancelledContracts.reduce((sum, contract) => sum + contract.principal_amount, 0),
  );

  const contractLabelById = new Map(contracts.map((contract) => [contract.id, contractLabel(contract)]));

  const documentSignedUrl = await getClientDocumentSignedUrl(supabase, client.document_photo_path);

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
      <Link
        href="/clientes"
        className="inline-flex w-fit items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" />
        Voltar para clientes
      </Link>

      <SpotlightCard>
        <CardHeader className="flex flex-row items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-primary to-accent-cyan text-sm font-bold text-primary-foreground">
            {initials(client.name)}
          </span>
          <div>
            <CardTitle className="text-xl">{client.name}</CardTitle>
            <p className="text-sm text-muted-foreground">{formatPhone(client.phone)}</p>
          </div>
        </CardHeader>
      </SpotlightCard>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <SpotlightCard className="flex flex-col gap-3 p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Total emprestado/vendido
            </span>
            <BanknoteIcon className="size-4 text-primary" />
          </div>
          <span className="text-2xl font-bold tracking-tight tabular-nums text-primary sm:text-3xl">
            {formatCurrency(totalLent)}
          </span>
          <span className="text-xs text-muted-foreground">
            {nonCancelledContracts.length} contrato{nonCancelledContracts.length === 1 ? "" : "s"} (soma do valor
            original, antes do juros)
          </span>
        </SpotlightCard>

        <SpotlightCard className="flex flex-col gap-3 p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Taxa de pagamento em dia
            </span>
            <CalendarCheck2Icon className={cn("size-4", ratePercent === null ? "text-muted-foreground" : ratePercent >= 70 ? "text-success" : ratePercent >= 40 ? "text-warning" : "text-destructive")} />
          </div>
          {ratePercent === null ? (
            <span className="text-sm text-muted-foreground">
              Sem histórico ainda — nenhuma parcela deste cliente venceu até hoje.
            </span>
          ) : (
            <>
              <span
                className={cn(
                  "text-2xl font-bold tracking-tight tabular-nums sm:text-3xl",
                  ratePercent >= 70 ? "text-success" : ratePercent >= 40 ? "text-warning" : "text-destructive",
                )}
              >
                {ratePercent}%
              </span>
              <span className="text-xs text-muted-foreground">
                {onTimeCount} de {dueCount} parcela{dueCount === 1 ? "" : "s"} vencida{dueCount === 1 ? "" : "s"} paga
                {onTimeCount === 1 ? "" : "s"} em dia (soma de todos os empréstimos/vendas deste cliente)
              </span>
            </>
          )}
        </SpotlightCard>

        <SpotlightCard className="flex flex-col gap-3 p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Total recebido deste cliente
            </span>
            <ReceiptIcon className="size-4 text-primary" />
          </div>
          <span className="text-2xl font-bold tracking-tight tabular-nums text-primary sm:text-3xl">
            {formatCurrency(payments.reduce((sum, payment) => sum + payment.principal_amount + payment.interest_amount, 0))}
          </span>
          <span className="text-xs text-muted-foreground">
            {payments.length} pagamento{payments.length === 1 ? "" : "s"} registrado{payments.length === 1 ? "" : "s"}
          </span>
        </SpotlightCard>
      </div>

      <ClientDetailsCard client={client} documentSignedUrl={documentSignedUrl} />

      <SpotlightCard>
        <CardHeader>
          <CardTitle className="text-base">Empréstimos e vendas</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {contracts.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum empréstimo ou venda cadastrado ainda.</p>
          ) : (
            contracts.map((contract) => (
              <Link
                key={contract.id}
                href={`/contracts/${contract.id}`}
                className="flex flex-col gap-1 rounded-lg border border-border bg-card p-3 text-sm transition-colors hover:bg-primary/8 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-2">
                  <ContractTypeBadge type={contract.type} />
                  <span className="font-medium">{formatCurrency(contract.total_amount)}</span>
                  <span className="text-xs text-muted-foreground">
                    {contract.installments_count}x · {PERIODICITY_LABELS[contract.periodicity]}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">{formatDate(contract.created_at.slice(0, 10))}</span>
                  <ContractStatusBadge status={contract.status} />
                </div>
              </Link>
            ))
          )}
        </CardContent>
      </SpotlightCard>

      <SpotlightCard>
        <CardHeader>
          <CardTitle className="text-base">Histórico de pagamentos (todos os empréstimos/vendas)</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {payments.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum pagamento registrado ainda.</p>
          ) : (
            payments.map((payment) => {
              const total = payment.principal_amount + payment.interest_amount;
              return (
                <div
                  key={payment.id}
                  className="flex flex-col gap-1 rounded-lg border border-border bg-card p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <span className="font-medium">{contractLabelById.get(payment.contract_id) ?? "Empréstimo/venda"}</span>
                    <span className="text-muted-foreground"> · {PAYMENT_METHOD_LABELS[payment.method]}</span>
                    {payment.is_settlement && <span className="text-muted-foreground"> · Quitação total</span>}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold">{formatCurrency(total)}</span>
                    <span className="text-xs text-muted-foreground">{formatDateTime(payment.paid_at)}</span>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </SpotlightCard>
    </main>
  );
}
