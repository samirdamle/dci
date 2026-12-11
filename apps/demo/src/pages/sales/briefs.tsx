import { dci } from '@samirdamle/dci-react';
import { Building2, Factory, Megaphone, PackageSearch } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { PageHeader, RecordTable, StatusBadge } from '@/components/crm';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { buildBriefsData, type ProductMatrixRow } from '@/data/briefs';
import { accountAnnotation } from '@/lib/annotations';
import { useLookups } from '@/lib/lookups';
import { count, money, moneyShort, percent, today, useOrg } from '@/lib/org';

type SectionFilter = 'all' | 'vendors' | 'accounts' | 'matrix';

const SECTION_OPTIONS: Array<{ value: SectionFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'vendors', label: 'Vendors' },
  { value: 'accounts', label: 'Accounts' },
  { value: 'matrix', label: 'Product Matrix' },
];

export function BriefsPage() {
  const org = useOrg();
  const lookup = useLookups(org);
  const now = today();
  const [section, setSection] = useState<SectionFilter>('all');

  const briefs = useMemo(() => buildBriefsData(org, now), [org, now]);

  const showVendors = section === 'all' || section === 'vendors';
  const showAccounts = section === 'all' || section === 'accounts';
  const showMatrix = section === 'all' || section === 'matrix';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Briefs & Catalog"
        hint={
          <>
            Select any text span to chat about it, or combine text selections with <kbd>Alt</kbd>
            +click on cards and matrix rows to compare.
          </>
        }
        actions={
          <div
            role="group"
            aria-label="Filter brief sections"
            className="inline-flex rounded-lg bg-muted p-1"
          >
            {SECTION_OPTIONS.map((opt) => (
              <Button
                key={opt.value}
                type="button"
                size="sm"
                variant={section === opt.value ? 'secondary' : 'ghost'}
                aria-pressed={section === opt.value}
                onClick={() => setSection(opt.value)}
                className={
                  section === opt.value
                    ? 'h-7 bg-background text-foreground shadow-xs hover:bg-background'
                    : 'h-7 text-foreground/75 hover:text-foreground'
                }
              >
                {opt.label}
              </Button>
            ))}
          </div>
        }
      />

      {showVendors && (
        <section aria-labelledby="vendors-heading" className="space-y-4">
          <div className="flex items-center gap-2">
            <Factory className="size-4 text-muted-foreground" />
            <h2 id="vendors-heading" className="text-lg font-semibold">
              Vendor &amp; Supply Chain Briefs
            </h2>
          </div>
          <div className="space-y-4">
            {briefs.vendors.map((v) => (
              <Card
                key={v.Id}
                {...dci({
                  id: v.Id,
                  type: 'vendor',
                  label: v.Name,
                  location: v.Location,
                  specialty: v.Specialty,
                  slaScore: v.SlaScore,
                  avgLeadTimeDays: v.AvgLeadTimeDays,
                  products: v.Products.join(', '),
                  openPipeline: v.OpenPipeline,
                })}
              >
                <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">{v.Name}</CardTitle>
                    <CardDescription>
                      {v.Location} · {v.Specialty}
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant="secondary">SLA {percent(v.SlaScore)}</Badge>
                    <Badge variant="outline">Avg lead time {v.AvgLeadTimeDays}d</Badge>
                    <Badge variant="outline">{moneyShort(v.OpenPipeline)} open pipeline</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm leading-6 text-foreground/90">
                  <div className="flex flex-wrap gap-1.5 pb-1">
                    {v.Products.map((p) => (
                      <Badge key={p} variant="outline" className="font-normal">
                        {p}
                      </Badge>
                    ))}
                  </div>
                  {v.Paragraphs.map((paragraph, i) => (
                    <p key={i}>{paragraph}</p>
                  ))}
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      {showAccounts && (
        <section aria-labelledby="accounts-heading" className="space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="size-4 text-muted-foreground" />
            <h2 id="accounts-heading" className="text-lg font-semibold">
              Key Account Field Memos &amp; QBRs
            </h2>
          </div>
          <div className="space-y-4">
            {briefs.accounts.map((b) => (
              <Card
                key={b.Id}
                {...dci(accountAnnotation(b.Account, lookup.userName(b.Account.OwnerId)))}
              >
                <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-base">
                        <Link
                          to={`/sales/accounts/${b.Account.Id}`}
                          className="text-primary hover:underline"
                        >
                          {b.Account.Name}
                        </Link>
                      </CardTitle>
                      <StatusBadge value={b.Account.Health} />
                      <StatusBadge value={b.Account.Rating} />
                    </div>
                    <CardDescription>
                      {b.Account.Industry} · {b.Account.BillingCity}, {b.Account.BillingState} ·
                      Owner: {b.OwnerName}
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant="secondary">{b.HighlightTag}</Badge>
                    <Badge variant="outline">
                      {b.OpenDealsCount} open ({moneyShort(b.OpenPipeline)})
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm leading-6 text-foreground/90">
                  {b.TopProducts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pb-1">
                      {b.TopProducts.map((p) => (
                        <Badge key={p} variant="outline" className="font-normal">
                          {p}
                        </Badge>
                      ))}
                    </div>
                  )}
                  {b.Paragraphs.map((paragraph, i) => (
                    <p key={i}>{paragraph}</p>
                  ))}
                </CardContent>
              </Card>
            ))}

            <Card
              {...dci({
                id: briefs.marketingMemo.Id,
                type: 'brief',
                label: briefs.marketingMemo.Title,
              })}
            >
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Megaphone className="mt-0.5 size-4 text-muted-foreground" />
                  <div>
                    <CardTitle className="text-base">{briefs.marketingMemo.Title}</CardTitle>
                    <CardDescription>{briefs.marketingMemo.Subtitle}</CardDescription>
                  </div>
                </div>
                <Badge variant="outline">Cross-Cloud</Badge>
              </CardHeader>
              <CardContent className="space-y-3 text-sm leading-6 text-foreground/90">
                {briefs.marketingMemo.Paragraphs.map((paragraph, i) => (
                  <p key={i}>{paragraph}</p>
                ))}
              </CardContent>
            </Card>
          </div>
        </section>
      )}

      {showMatrix && (
        <section aria-labelledby="matrix-heading" className="space-y-4">
          <div className="flex items-center gap-2">
            <PackageSearch className="size-4 text-muted-foreground" />
            <h2 id="matrix-heading" className="text-lg font-semibold">
              Product–Vendor–Account Matrix
            </h2>
          </div>
          <Card>
            <CardContent className="space-y-5 pt-6">
              <RecordTable<ProductMatrixRow>
                id="product-matrix"
                label="Product Matrix"
                filterable
                rows={briefs.matrix}
                annotateRow={(r) => ({
                  id: r.Id,
                  type: 'product-metric',
                  label: r.Product,
                  vendor: r.Vendor,
                  category: r.Category,
                  unitPrice: r.UnitPrice,
                  grossMargin: r.GrossMargin,
                  leadTimeDays: r.LeadTimeDays,
                  defectRate: r.DefectRate,
                  openUnits: r.OpenUnits,
                  openPipeline: r.OpenPipeline,
                  topAccount: r.TopAccount,
                })}
                columns={[
                  { field: 'Product', header: 'Product', wrap: true },
                  { field: 'Vendor', header: 'Vendor', wrap: true },
                  {
                    field: 'UnitPrice',
                    header: 'Unit Price',
                    align: 'right',
                    cell: (r) => money(r.UnitPrice),
                  },
                  {
                    field: 'GrossMargin',
                    header: 'Margin',
                    align: 'right',
                    cell: (r) => percent(r.GrossMargin),
                  },
                  {
                    field: 'LeadTimeDays',
                    header: 'Lead Time',
                    align: 'right',
                    cell: (r) => `${r.LeadTimeDays}d`,
                  },
                  {
                    field: 'DefectRate',
                    header: 'Defect Rate',
                    align: 'right',
                    cell: (r) => percent(r.DefectRate, 1),
                  },
                  {
                    field: 'OpenUnits',
                    header: 'Open Units',
                    align: 'right',
                    cell: (r) => count(r.OpenUnits),
                  },
                  {
                    field: 'OpenPipeline',
                    header: 'Open Pipeline',
                    align: 'right',
                    cell: (r) => money(r.OpenPipeline),
                  },
                  { field: 'TopAccount', header: 'Top Account', wrap: true },
                ]}
              />
              <div
                className="space-y-3 border-t pt-4 text-sm leading-6 text-foreground/90"
                {...dci({
                  id: 'brief.matrix.commentary',
                  type: 'brief',
                  label: 'Matrix executive commentary',
                })}
              >
                <h3 className="text-sm font-semibold">Executive Matrix Takeaways</h3>
                {briefs.matrixCommentary.map((paragraph, i) => (
                  <p key={i}>{paragraph}</p>
                ))}
              </div>
            </CardContent>
          </Card>
        </section>
      )}
    </div>
  );
}
