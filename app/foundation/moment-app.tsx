"use client";

import * as React from "react";
import { Check, FileText, MapPin, Package } from "lucide-react";
import { FoldSection } from "@/registry/fold-ui/fold-section/fold-section";
import { FoldTabs } from "@/registry/fold-ui/fold-tabs/fold-tabs";
import { FoldCard } from "@/registry/fold-ui/fold-card/fold-card";
import { FoldAccordion } from "@/registry/fold-ui/fold-accordion/fold-accordion";
import { FoldMenu } from "@/registry/fold-ui/fold-menu/fold-menu";
import { FoldField } from "@/registry/fold-ui/fold-field/fold-field";
import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldDialog } from "@/registry/fold-ui/fold-dialog/fold-dialog";
import {
  PAPER_STOCKS,
  SAMPLE_FORMATS,
  createInitialDispatchState,
  submitDispatchOrder,
  validateDispatchForm,
  type DispatchErrors,
  type DispatchOrder,
  type PaperStock,
  type PaperStockId,
  type SampleFormatId,
} from "./dispatch-state";

export type MomentAppProps = {
  grain: number;
  speed: number;
};

const STOCK_SWATCH_TONE: Record<PaperStockId, "surface" | "celadon" | "stage"> = {
  kozo: "surface",
  mitsumata: "stage",
  gampi: "celadon",
};

function SpecimenCard({
  stock,
  grain,
  speed,
}: {
  stock: PaperStock;
  grain: number;
  speed: number;
}) {
  return (
    <FoldCard
      title={`${stock.name} specimen sheet`}
      frontTone={STOCK_SWATCH_TONE[stock.id]}
      backTone="ink"
      frontActionLabel="Mill specifications"
      backActionLabel="Paper face"
      frontHint={`${stock.weight} · ${stock.origin}`}
      backHint={stock.batch}
      grain={grain}
      speed={speed}
      front={
        <div className="flex flex-1 flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-4 border-b border-[var(--sheet-rule,var(--fold-rule))] pb-4">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--sheet-muted,var(--fold-ink-muted))]">
                {stock.origin}
              </p>
              <h4 className="mt-1 text-2xl font-semibold tracking-[-0.02em] text-[var(--sheet-fg,var(--fold-ink))]">
                {stock.name}
              </h4>
            </div>
            <span className="shrink-0 border border-[var(--sheet-rule,var(--fold-rule))] px-2.5 py-1 font-mono text-xs font-medium text-[var(--sheet-fg,var(--fold-ink))]">
              {stock.weight}
            </span>
          </div>

          <p className="max-w-[46ch] text-base leading-relaxed text-[var(--sheet-fg,var(--fold-ink))]">
            {stock.summary}
          </p>

          <dl className="grid grid-cols-1 gap-3 border-t border-[var(--sheet-rule,var(--fold-rule))] pt-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="font-mono text-xs uppercase tracking-[0.1em] text-[var(--sheet-muted,var(--fold-ink-muted))]">
                Grain
              </dt>
              <dd className="mt-0.5 text-[var(--sheet-fg,var(--fold-ink))]">
                {stock.grain}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-xs uppercase tracking-[0.1em] text-[var(--sheet-muted,var(--fold-ink-muted))]">
                Lead time
              </dt>
              <dd className="mt-0.5 text-[var(--sheet-fg,var(--fold-ink))]">
                {stock.leadTime}
              </dd>
            </div>
          </dl>
        </div>
      }
      back={
        <div className="flex flex-1 flex-col justify-between gap-4">
          <div className="border-b border-[var(--sheet-rule,var(--fold-rule))] pb-3">
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--sheet-muted)]">
              Mill specification sheet
            </p>
            <h4 className="mt-1 text-xl font-semibold tracking-[-0.02em]">
              {stock.name} ({stock.weight})
            </h4>
          </div>

          <dl className="grid grid-cols-1 gap-3 text-sm">
            <div className="border-b border-[var(--sheet-rule,var(--fold-rule))] pb-2.5">
              <dt className="font-mono text-xs uppercase tracking-[0.1em] text-[var(--sheet-muted)]">
                Sizing
              </dt>
              <dd className="mt-0.5">{stock.sizing}</dd>
            </div>
            <div className="border-b border-[var(--sheet-rule,var(--fold-rule))] pb-2.5">
              <dt className="font-mono text-xs uppercase tracking-[0.1em] text-[var(--sheet-muted)]">
                Drying
              </dt>
              <dd className="mt-0.5">{stock.drying}</dd>
            </div>
            <div>
              <dt className="font-mono text-xs uppercase tracking-[0.1em] text-[var(--sheet-muted)]">
                Batch record
              </dt>
              <dd className="mt-0.5 font-mono text-xs">{stock.batch}</dd>
            </div>
          </dl>
        </div>
      }
    />
  );
}

/**
 * Moment 4: One complete, believable application screen (Otake Paper Mill
 * Sample Dispatch) built from 8 of the 9 foundation components working
 * together in an end-to-end task.
 */
export function MomentApp({ grain, speed }: MomentAppProps) {
  const [state, setState] = React.useState(createInitialDispatchState);
  const [errors, setErrors] = React.useState<DispatchErrors>({});
  const [receiptOpen, setReceiptOpen] = React.useState(false);
  const [completedOrder, setCompletedOrder] = React.useState<DispatchOrder | null>(
    null,
  );
  const submitButtonRef = React.useRef<HTMLButtonElement>(null);

  const selectedStock =
    PAPER_STOCKS.find((item) => item.id === state.stockId) ?? PAPER_STOCKS[0];
  const selectedFormat =
    SAMPLE_FORMATS.find((item) => item.id === state.formatId) ?? SAMPLE_FORMATS[0];

  const handleStockChange = (id: string) => {
    setState((prev) => ({ ...prev, stockId: id as PaperStockId }));
  };

  const handleFormatSelect = (id: SampleFormatId) => {
    setState((prev) => ({ ...prev, formatId: id }));
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const nextErrors = validateDispatchForm({
      recipient: state.recipient,
      address: state.address,
    });
    setErrors(nextErrors);
    if (nextErrors.recipient || nextErrors.address) return;

    const order = submitDispatchOrder(state);
    setCompletedOrder(order);
    setReceiptOpen(true);
  };

  const handleReset = () => {
    setCompletedOrder(null);
    setErrors({});
    setState((prev) => ({
      ...prev,
      recipient: "",
      address: "",
    }));
  };

  return (
    <FoldSection
      id="mill-dispatch"
      ariaLabelledBy="moment-4-heading"
      maxAngle={5}
      speed={speed}
      className="leaf"
    >
      <div
        data-testid="moment-4-app"
        className="px-0 py-3 sm:px-4 sm:py-6"
      >
        <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--ink-soft)]">
              Otake Paper Mill · Echizen, Fukui
            </p>
            <h2 id="moment-4-heading" className="t-title mt-1">
              Request a washi sample sheet.
            </h2>
          </div>
          <p className="max-w-[38ch] text-sm text-[var(--ink-soft)]">
            Choose a vat stock, inspect its mill notes, pick a sheet cut, and log a sample parcel.
          </p>
        </div>

        {/* Framed studio application screen */}
        <div className="border border-[var(--fold-rule-strong)] bg-[var(--fold-surface)] text-[var(--fold-ink)]">
          {/* App masthead bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--fold-rule)] bg-[var(--fold-stage)] px-4 py-3 sm:px-6">
            <div className="flex items-center gap-2.5 text-sm font-semibold">
              <FileText className="h-4 w-4 text-[var(--fold-accent)]" aria-hidden="true" />
              <span>Sample Dispatch Desk</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-[var(--fold-ink-muted)]">
              <span>{selectedStock.name}</span>
              <span>{selectedFormat.label}</span>
              <span>{selectedStock.weight}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 divide-y divide-[var(--fold-rule)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
            {/* Left pane: stock selector tabs, reversible specimen card, mill notes */}
            <div className="flex flex-col gap-5 p-3 sm:gap-6 sm:p-6 lg:col-span-7">
              <FoldTabs
                label="Washi paper stock"
                value={state.stockId}
                onValueChange={handleStockChange}
                grain={grain}
                speed={speed}
                items={PAPER_STOCKS.map((stock) => ({
                  id: stock.id,
                  label: stock.name,
                  panel: (
                    <div className="pt-4">
                      <SpecimenCard
                        stock={stock}
                        grain={grain}
                        speed={speed}
                      />
                    </div>
                  ),
                }))}
              />

              <FoldAccordion
                tone="stage"
                grain={grain}
                speed={speed}
                items={[
                  {
                    id: "milling",
                    title: "Milling and drying notes",
                    summary: "How each sheet is screened and cured",
                    content: (
                      <div className="space-y-2 text-sm leading-relaxed text-[var(--sheet-fg,var(--fold-ink))]">
                        <p>{selectedStock.drying}.</p>
                        <p className="text-[var(--sheet-muted,var(--fold-ink-muted))]">
                          Sizing: {selectedStock.sizing}. Every parcel includes a dated vat tag from {selectedStock.origin}.
                        </p>
                      </div>
                    ),
                  },
                  {
                    id: "postage",
                    title: "Posting from Echizen",
                    summary: selectedStock.leadTime,
                    content: (
                      <div className="space-y-2 text-sm leading-relaxed text-[var(--sheet-fg,var(--fold-ink))]">
                        <p>
                          Sheets travel flat between archival board stiffeners inside a wax-sealed cedar envelope.
                        </p>
                        <p className="text-[var(--sheet-muted,var(--fold-ink-muted))]">
                          No charge for studio proofs up to three stocks per quarter.
                        </p>
                      </div>
                    ),
                  },
                ]}
              />
            </div>

            {/* Right pane: sheet cut menu + dispatch address form or completed slip */}
            <div className="flex flex-col justify-between gap-5 bg-[var(--fold-surface)] p-3 sm:gap-6 sm:p-6 lg:col-span-5">
              {completedOrder ? (
                <div
                  data-testid="dispatch-complete"
                  className="flex flex-1 flex-col justify-between gap-6"
                >
                  <div className="space-y-4">
                    <div className="inline-flex items-center gap-2 border border-[var(--fold-rule-strong)] bg-[var(--fold-stage)] px-3 py-1.5 font-mono text-xs font-semibold uppercase tracking-[0.1em]">
                      <Check className="h-3.5 w-3.5 text-[var(--fold-accent)]" aria-hidden="true" />
                      <span>Parcel logged · {completedOrder.referenceCode}</span>
                    </div>

                    <div>
                      <h3 className="text-xl font-semibold tracking-[-0.02em]">
                        Sample sheet queued for posting.
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-[var(--fold-ink-muted)]">
                        {completedOrder.stockName} ({completedOrder.weight}), cut as{" "}
                        {completedOrder.formatLabel}, will leave Echizen for{" "}
                        {completedOrder.recipient}.
                      </p>
                    </div>

                    <dl className="divide-y divide-[var(--fold-rule)] border border-[var(--fold-rule)] bg-[var(--fold-stage)] text-sm">
                      <div className="flex items-baseline justify-between gap-3 px-4 py-2.5">
                        <dt className="text-[var(--fold-ink-muted)]">Stock</dt>
                        <dd className="font-medium">
                          {completedOrder.stockName} · {completedOrder.weight}
                        </dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-3 px-4 py-2.5">
                        <dt className="text-[var(--fold-ink-muted)]">Sheet cut</dt>
                        <dd className="font-medium">
                          {completedOrder.formatLabel} ({completedOrder.dimensions})
                        </dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-3 px-4 py-2.5">
                        <dt className="text-[var(--fold-ink-muted)]">Recipient</dt>
                        <dd className="font-medium">{completedOrder.recipient}</dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-3 px-4 py-2.5">
                        <dt className="text-[var(--fold-ink-muted)]">Address</dt>
                        <dd className="text-right font-medium">
                          {completedOrder.address}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <FoldButton
                      variant="secondary"
                      onClick={() => setReceiptOpen(true)}
                    >
                      View dispatch slip
                    </FoldButton>
                    <FoldButton
                      variant="primary"
                      data-testid="dispatch-reset"
                      onClick={handleReset}
                    >
                      Request another sheet
                    </FoldButton>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit}
                  noValidate
                  className="flex flex-1 flex-col justify-between gap-6"
                >
                  <div className="space-y-5">
                    <div>
                      <h3 className="text-lg font-semibold tracking-[-0.02em]">
                        Parcel details
                      </h3>
                      <p className="mt-1 text-sm text-[var(--fold-ink-muted)]">
                        {selectedStock.name} · {selectedStock.weight} ·{" "}
                        {selectedFormat.foldNote}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <span className="block text-sm font-semibold text-[var(--fold-ink)]">
                        Sheet cut
                      </span>
                      <FoldMenu
                        label={`Sheet cut: ${selectedFormat.label}`}
                        variant="secondary"
                        tone="surface"
                        grain={grain}
                        speed={speed}
                        panelClassName="w-full min-w-[16rem]"
                        items={SAMPLE_FORMATS.map((fmt) => ({
                          id: fmt.id,
                          label: fmt.label,
                          detail: fmt.dimensions,
                          onSelect: () => handleFormatSelect(fmt.id),
                        }))}
                      />
                    </div>

                    <FoldField
                      label="Recipient"
                      hint="Name or bindery"
                      error={errors.recipient}
                      required
                      speed={speed}
                    >
                      {(ariaProps) => (
                        <input
                          {...ariaProps}
                          type="text"
                          value={state.recipient}
                          onChange={(e) => {
                            const val = e.target.value;
                            setState((prev) => ({ ...prev, recipient: val }));
                            if (errors.recipient && val.trim().length >= 2) {
                              setErrors((prev) => ({
                                ...prev,
                                recipient: undefined,
                              }));
                            }
                          }}
                          placeholder="Hana Takahashi"
                          data-testid="dispatch-recipient"
                          className="min-h-11 w-full border border-[var(--fold-rule-strong)] bg-[var(--fold-stage)] px-3.5 text-base text-[var(--fold-ink)] placeholder:text-[var(--fold-ink-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--fold-accent)]"
                        />
                      )}
                    </FoldField>

                    <FoldField
                      label="Studio or street address"
                      hint="City and postal code"
                      error={errors.address}
                      required
                      speed={speed}
                    >
                      {(ariaProps) => (
                        <input
                          {...ariaProps}
                          type="text"
                          value={state.address}
                          onChange={(e) => {
                            const val = e.target.value;
                            setState((prev) => ({ ...prev, address: val }));
                            if (errors.address && val.trim().length >= 5) {
                              setErrors((prev) => ({
                                ...prev,
                                address: undefined,
                              }));
                            }
                          }}
                          placeholder="14-2 Nakagyo-ku, Kyoto 604-8006"
                          data-testid="dispatch-address"
                          className="min-h-11 w-full border border-[var(--fold-rule-strong)] bg-[var(--fold-stage)] px-3.5 text-base text-[var(--fold-ink)] placeholder:text-[var(--fold-ink-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--fold-accent)]"
                        />
                      )}
                    </FoldField>
                  </div>

                  <div className="border-t border-[var(--fold-rule)] pt-4">
                    <FoldButton
                      ref={submitButtonRef}
                      type="submit"
                      variant="primary"
                      size="lg"
                      data-testid="dispatch-submit"
                      className="w-full justify-center"
                    >
                      <Package className="h-4 w-4" aria-hidden="true" />
                      <span>Request sample sheet</span>
                    </FoldButton>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>

        {/* Real modal dispatch slip confirmation */}
        <FoldDialog
          open={receiptOpen}
          onOpenChange={setReceiptOpen}
          originRef={submitButtonRef}
          kicker={
            completedOrder
              ? `Otake Paper Mill · ${completedOrder.referenceCode}`
              : "Otake Paper Mill"
          }
          title="Sample dispatch slip"
          tone="surface"
          grain={grain}
          speed={speed}
          footerHint=""
        >
          {completedOrder && (
            <div data-testid="dispatch-receipt" className="space-y-5">
              <p className="text-base leading-relaxed text-[var(--fold-ink)]">
                Your specimen sheet has been scheduled for board-backed packing at{" "}
                {selectedStock.origin}.
              </p>

              <dl className="divide-y divide-[var(--fold-rule)] border border-[var(--fold-rule)] bg-[var(--fold-stage)] text-sm">
                <div className="flex items-baseline justify-between gap-3 px-4 py-2.5">
                  <dt className="text-[var(--fold-ink-muted)]">Reference</dt>
                  <dd className="font-mono font-semibold">
                    {completedOrder.referenceCode}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3 px-4 py-2.5">
                  <dt className="text-[var(--fold-ink-muted)]">Paper stock</dt>
                  <dd className="font-medium">
                    {completedOrder.stockName} ({completedOrder.weight})
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3 px-4 py-2.5">
                  <dt className="text-[var(--fold-ink-muted)]">Format</dt>
                  <dd className="font-medium">
                    {completedOrder.formatLabel} · {completedOrder.dimensions}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3 px-4 py-2.5">
                  <dt className="inline-flex items-center gap-1.5 text-[var(--fold-ink-muted)]">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Destination</span>
                  </dt>
                  <dd className="text-right font-medium">
                    <div>{completedOrder.recipient}</div>
                    <div className="text-[var(--fold-ink-muted)]">
                      {completedOrder.address}
                    </div>
                  </dd>
                </div>
              </dl>

              <div className="flex justify-end">
                <FoldButton
                  variant="primary"
                  data-testid="dispatch-receipt-done"
                  onClick={() => setReceiptOpen(false)}
                >
                  Done
                </FoldButton>
              </div>
            </div>
          )}
        </FoldDialog>
      </div>
    </FoldSection>
  );
}
