import type { Account, OrgData } from './types';

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});
const compactUsd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
});
const money = (n: number) => usd.format(n);
const moneyShort = (n: number) => compactUsd.format(n);
const percent = (n: number, digits = 0) => `${(n * 100).toFixed(digits)}%`;
function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export interface ProductSpec {
  product: string;
  vendorId: string;
  vendorName: string;
  category: 'Shelters' | 'Apparel' | 'Packs & Sleep' | 'Hardware';
  unitPrice: number;
  grossMargin: number;
  leadTimeDays: number;
  defectRate: number;
  moq: number;
}

export interface ProductMatrixRow {
  Id: string;
  Product: string;
  Vendor: string;
  Category: ProductSpec['category'];
  UnitPrice: number;
  GrossMargin: number;
  LeadTimeDays: number;
  DefectRate: number;
  OpenUnits: number;
  OpenPipeline: number;
  TopAccount: string;
}

export interface VendorBrief {
  Id: string;
  Name: string;
  Location: string;
  Specialty: string;
  SlaScore: number;
  AvgLeadTimeDays: number;
  Products: string[];
  OpenPipeline: number;
  Paragraphs: string[];
}

export interface AccountBrief {
  Id: string;
  Account: Account;
  OwnerName: string;
  HighlightTag: string;
  OpenDealsCount: number;
  OpenPipeline: number;
  StalledDealsCount: number;
  TopProducts: string[];
  Paragraphs: string[];
}

export interface BriefsData {
  vendors: VendorBrief[];
  accounts: AccountBrief[];
  matrix: ProductMatrixRow[];
  matrixCommentary: string[];
  marketingMemo: {
    Id: string;
    Title: string;
    Subtitle: string;
    Paragraphs: string[];
  };
}

export const PRODUCT_SPECS: ProductSpec[] = [
  {
    product: 'Summit 4P Tent',
    vendorId: 'vnd.cascade',
    vendorName: 'Cascade Technical Textiles',
    category: 'Shelters',
    unitPrice: 420,
    grossMargin: 0.44,
    leadTimeDays: 42,
    defectRate: 0.018,
    moq: 50,
  },
  {
    product: 'Ridge 2P Tent',
    vendorId: 'vnd.cascade',
    vendorName: 'Cascade Technical Textiles',
    category: 'Shelters',
    unitPrice: 260,
    grossMargin: 0.41,
    leadTimeDays: 35,
    defectRate: 0.012,
    moq: 40,
  },
  {
    product: 'Storm Shell Jacket',
    vendorId: 'vnd.cascade',
    vendorName: 'Cascade Technical Textiles',
    category: 'Apparel',
    unitPrice: 210,
    grossMargin: 0.52,
    leadTimeDays: 28,
    defectRate: 0.009,
    moq: 60,
  },
  {
    product: 'Trailhead 45L Pack',
    vendorId: 'vnd.highland',
    vendorName: 'Highland Packworks & Down Co.',
    category: 'Packs & Sleep',
    unitPrice: 180,
    grossMargin: 0.48,
    leadTimeDays: 21,
    defectRate: 0.011,
    moq: 30,
  },
  {
    product: 'Daypack 22L',
    vendorId: 'vnd.highland',
    vendorName: 'Highland Packworks & Down Co.',
    category: 'Packs & Sleep',
    unitPrice: 75,
    grossMargin: 0.55,
    leadTimeDays: 14,
    defectRate: 0.007,
    moq: 80,
  },
  {
    product: 'Down Sleeping Bag',
    vendorId: 'vnd.highland',
    vendorName: 'Highland Packworks & Down Co.',
    category: 'Packs & Sleep',
    unitPrice: 290,
    grossMargin: 0.46,
    leadTimeDays: 30,
    defectRate: 0.014,
    moq: 25,
  },
  {
    product: 'Trekking Poles (pair)',
    vendorId: 'vnd.kestrel',
    vendorName: 'Kestrel Alpine Hardware',
    category: 'Hardware',
    unitPrice: 95,
    grossMargin: 0.54,
    leadTimeDays: 16,
    defectRate: 0.006,
    moq: 40,
  },
  {
    product: 'Camp Stove Kit',
    vendorId: 'vnd.kestrel',
    vendorName: 'Kestrel Alpine Hardware',
    category: 'Hardware',
    unitPrice: 120,
    grossMargin: 0.49,
    leadTimeDays: 24,
    defectRate: 0.015,
    moq: 35,
  },
];

function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function summarizeAccountProducts(org: OrgData, accountId: string) {
  const opps = org.Opportunity.filter((o) => o.AccountId === accountId);
  const oppIds = new Set(opps.map((o) => o.Id));
  const counts = new Map<string, { units: number; total: number }>();
  for (const li of org.OpportunityLineItem) {
    if (!oppIds.has(li.OpportunityId)) continue;
    const prev = counts.get(li.Product) ?? { units: 0, total: 0 };
    counts.set(li.Product, { units: prev.units + li.Quantity, total: prev.total + li.TotalPrice });
  }
  return [...counts.entries()]
    .map(([product, stats]) => ({ product, ...stats }))
    .sort((a, b) => b.total - a.total);
}

/** Generate narrative QBR/field notes for any account in the org. */
export function buildAccountBrief(
  account: Account,
  org: OrgData,
  ownerName: string,
  todayStr: string,
): AccountBrief {
  const opps = org.Opportunity.filter((o) => o.AccountId === account.Id);
  const open = opps.filter((o) => !o.StageName.startsWith('Closed'));
  const stalled = open.filter((o) => o.CloseDate < todayStr);
  const won = opps.filter((o) => o.StageName === 'Closed Won');
  const lost = opps.filter((o) => o.StageName === 'Closed Lost');
  const contacts = org.Contact.filter((c) => c.AccountId === account.Id);
  const decisionMaker =
    contacts.find((c) => c.Role === 'Decision Maker' || c.Role === 'Economic Buyer') ?? contacts[0];
  const openPipeline = open.reduce((s, o) => s + o.Amount, 0);
  const wonTotal = won.reduce((s, o) => s + o.Amount, 0);
  const productMix = summarizeAccountProducts(org, account.Id);
  const topProducts = productMix.slice(0, 3).map((p) => p.product);
  const leadProduct = productMix[0];
  const primaryOpen = [...open].sort((a, b) => b.Amount - a.Amount)[0];

  const p1 = `${account.Name} is a ${account.Rating.toLowerCase()}-rated ${account.Industry.toLowerCase()} ${account.Type.toLowerCase()} headquartered in ${account.BillingCity}, ${account.BillingState}, generating roughly ${moneyShort(account.AnnualRevenue)} in annual revenue and managed by ${ownerName}. Across ${opps.length} tracked opportunities, the account has ${won.length} closed-won order${won.length === 1 ? '' : 's'} totaling ${money(wonTotal)} alongside ${open.length} active deal${open.length === 1 ? '' : 's'} worth ${money(openPipeline)} in open pipeline.${decisionMaker ? ` Primary commercial alignment runs through ${decisionMaker.Name} (${decisionMaker.Title}, ${decisionMaker.Role}), who coordinates seasonal floor allocations and replenishment schedules.` : ''}`;

  const p2 = leadProduct
    ? `Order history and open quotes show ${account.Name} leans heavily on ${leadProduct.product} (${leadProduct.units.toLocaleString('en-US')} quoted units, ${money(leadProduct.total)} line-item value)${productMix[1] ? ` paired with ${productMix[1].product} and ${productMix[2]?.product ?? 'core trail accessories'}` : ''}. ${primaryOpen ? `Their largest active opportunity, "${primaryOpen.Name}", sits in ${primaryOpen.StageName} at ${money(primaryOpen.Amount)} with a target close date of ${formatDate(primaryOpen.CloseDate)} and next step "${primaryOpen.NextStep || 'confirming final assortment'}".` : 'There are no open expansion deals queued for this quarter, making an early-season assortment review essential before competitor catalogs lock.'}`
    : `${account.Name} currently has minimal line-item history logged in the org, creating an opportunity to introduce starter assortments built around high-margin Daypack 22L and Storm Shell Jacket bundles.`;

  const p3 =
    stalled.length > 0
      ? `Account health is flagged as ${account.Health} because ${stalled.length} open deal${stalled.length === 1 ? ' is' : 's are'} past target close (${stalled.map((o) => `${o.Name}, due ${formatDate(o.CloseDate)}`).join('; ')}). Field notes indicate buyer bandwidth slowed during legal/pricing review, and Cascade Technical Textiles' 42-day lead time on Summit 4P Tent orders means further slippage risks missing spring floor sets. Recommended action: anchor a 15-minute executive check-in this week offering split-shipment scheduling or a Kestrel Alpine Hardware bundle to protect margin without cutting unit list price.`
      : lost.length > 0
        ? `Although no current deals are overdue, ${account.Health} status reflects ${lost.length} prior closed-lost deal${lost.length === 1 ? '' : 's'} where landed cost and delivery windows fell short of regional distributor terms. Securing a committed forecast 45 days ahead of peak season and pairing lower-margin shelters with 52%–55% margin Storm Shell Jacket or Daypack 22L units will stabilize account profitability.`
        : `Account health remains ${account.Health} with zero stalled deals and clean delivery execution across recent cycles. To expand wallet share above ${money(openPipeline || 50_000)}, ${ownerName} should pitch quarterly auto-replenishment on fast-turn Kestrel hardware alongside early-commitment volume tiers for next season's shelter buy.`;

  const HighlightTag =
    stalled.length > 0
      ? `${stalled.length} stalled deal${stalled.length > 1 ? 's' : ''}`
      : primaryOpen && primaryOpen.Amount >= 75_000
        ? 'Flagship expansion'
        : `${account.Health} · ${account.Rating}`;

  return {
    Id: `brief.account.${account.Id}`,
    Account: account,
    OwnerName: ownerName,
    HighlightTag,
    OpenDealsCount: open.length,
    OpenPipeline: openPipeline,
    StalledDealsCount: stalled.length,
    TopProducts: topProducts,
    Paragraphs: [p1, p2, p3],
  };
}

/** Build the complete Vendor, Product & Account Briefs dataset from live org records. */
export function buildBriefsData(org: OrgData, todayStr: string): BriefsData {
  const accountById = new Map(org.Account.map((a) => [a.Id, a]));
  const oppById = new Map(org.Opportunity.map((o) => [o.Id, o]));
  const userById = new Map(org.User.map((u) => [u.Id, u]));
  const openOpps = org.Opportunity.filter((o) => !o.StageName.startsWith('Closed'));
  const openOppIds = new Set(openOpps.map((o) => o.Id));

  // Build live Product–Vendor Matrix rows from OpportunityLineItem + Opportunity.
  const matrix: ProductMatrixRow[] = PRODUCT_SPECS.map((spec) => {
    let openUnits = 0;
    let openPipeline = 0;
    const byAccount = new Map<string, number>();

    for (const li of org.OpportunityLineItem) {
      if (li.Product !== spec.product) continue;
      const opp = oppById.get(li.OpportunityId);
      if (!opp) continue;
      byAccount.set(opp.AccountId, (byAccount.get(opp.AccountId) ?? 0) + li.TotalPrice);
      if (openOppIds.has(opp.Id)) {
        openUnits += li.Quantity;
        openPipeline += li.TotalPrice;
      }
    }

    const topAccountId = [...byAccount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const topAccount = topAccountId ? (accountById.get(topAccountId)?.Name ?? '—') : '—';

    return {
      Id: `product.${slug(spec.product)}`,
      Product: spec.product,
      Vendor: spec.vendorName,
      Category: spec.category,
      UnitPrice: spec.unitPrice,
      GrossMargin: spec.grossMargin,
      LeadTimeDays: spec.leadTimeDays,
      DefectRate: spec.defectRate,
      OpenUnits: openUnits,
      OpenPipeline: openPipeline,
      TopAccount: topAccount,
    };
  });

  const rowFor = (product: string) => matrix.find((r) => r.Product === product)!;
  const flagship =
    org.Opportunity.find((o) => o.Name.endsWith('200 Tents')) ??
    [...openOpps].sort((a, b) => b.Amount - a.Amount)[0];
  const flagshipAccount = flagship ? accountById.get(flagship.AccountId) : org.Account[0];
  const stalledOpps = openOpps.filter((o) => o.CloseDate < todayStr);
  const criticalAccount =
    org.Account.find((a) => a.Health === 'Critical') ??
    org.Account.find((a) => a.Health === 'At Risk') ??
    org.Account[1]!;
  const healthyAccount =
    org.Account.find(
      (a) => a.Health === 'Healthy' && a.Id !== flagshipAccount?.Id && a.Type === 'Customer',
    ) ?? org.Account[2]!;

  const summit = rowFor('Summit 4P Tent');
  const ridge = rowFor('Ridge 2P Tent');
  const shell = rowFor('Storm Shell Jacket');
  const pack45 = rowFor('Trailhead 45L Pack');
  const daypack = rowFor('Daypack 22L');
  const bag = rowFor('Down Sleeping Bag');
  const poles = rowFor('Trekking Poles (pair)');
  const stove = rowFor('Camp Stove Kit');

  const vendors: VendorBrief[] = [
    {
      Id: 'vnd.cascade',
      Name: 'Cascade Technical Textiles',
      Location: 'Bellingham, WA',
      Specialty: '3-Season Shelters & Seam-Sealed Outerwear',
      SlaScore: 0.94,
      AvgLeadTimeDays: 35,
      Products: ['Summit 4P Tent', 'Ridge 2P Tent', 'Storm Shell Jacket'],
      OpenPipeline: summit.OpenPipeline + ridge.OpenPipeline + shell.OpenPipeline,
      Paragraphs: [
        `Cascade Technical Textiles manufactures Summit Gear Co.'s core shelter and waterproof shell program out of Bellingham, covering the flagship Summit 4P Tent (${money(summit.UnitPrice)} wholesale, ${percent(summit.GrossMargin)} gross margin), the Ridge 2P Tent (${money(ridge.UnitPrice)}, ${percent(ridge.GrossMargin)} margin), and the Storm Shell Jacket (${money(shell.UnitPrice)}, ${percent(shell.GrossMargin)} margin). Together these three lines represent ${money(summit.OpenPipeline + ridge.OpenPipeline + shell.OpenPipeline)} in open line-item pipeline across active deals. Their 40D silicone-coated ripstop fly fabric passes a 3,000 mm hydrostatic head rating, which keeps warranty claims low on Storm Shell Jacket orders (${percent(shell.DefectRate, 1)} defect rate) compared with ${percent(summit.DefectRate, 1)} on larger four-person pole assemblies.`,
        `Supply planning requires watching Cascade's seam-taping and dye-lot capacity carefully: orders under 100 units ship within 35 to 42 days, but bulk tent runs above 150 units currently incur an extra 10-day curing buffer during peak spring allocation. Minimum order quantities are 50 units for the Summit 4P Tent and 40 units for the Ridge 2P Tent; hitting 200+ combined shelter units unlocks an 11% volume rebate tier that preserves rep margin without lowering list price. That volume tier is central to ${flagshipAccount?.Name ?? 'our flagship retail account'}'s pending ${flagship ? `${flagship.Name} (${money(flagship.Amount)})` : '200-tent proposal'} closing ${flagship ? formatDate(flagship.CloseDate) : 'this quarter'}.`,
        `From a merchandising standpoint, Cascade's split between shelters and apparel creates an immediate cross-sell lever for Account Executives. When buyers push back on Summit 4P Tent lead times (${summit.LeadTimeDays} days) or Ridge 2P Tent margin (${percent(ridge.GrossMargin)}), reps should pair the order with Storm Shell Jacket runs—which ship in ${shell.LeadTimeDays} days at ${percent(shell.GrossMargin)} gross margin—so blended deal profitability stays above 47% even when freight concessions are granted.`,
      ],
    },
    {
      Id: 'vnd.highland',
      Name: 'Highland Packworks & Down Co.',
      Location: 'Salt Lake City, UT',
      Specialty: 'Modular Packs & RDS-Certified Sleep Systems',
      SlaScore: 0.97,
      AvgLeadTimeDays: 22,
      Products: ['Trailhead 45L Pack', 'Daypack 22L', 'Down Sleeping Bag'],
      OpenPipeline: pack45.OpenPipeline + daypack.OpenPipeline + bag.OpenPipeline,
      Paragraphs: [
        `Highland Packworks & Down Co. operates a responsive cut-and-sew and baffle-filling facility in Salt Lake City, supplying the Trailhead 45L Pack (${money(pack45.UnitPrice)}, ${percent(pack45.GrossMargin)} margin), the Daypack 22L (${money(daypack.UnitPrice)}, ${percent(daypack.GrossMargin)} margin), and the Down Sleeping Bag (${money(bag.UnitPrice)}, ${percent(bag.GrossMargin)} margin). Highland maintains a 97% on-time SLA across ${money(pack45.OpenPipeline + daypack.OpenPipeline + bag.OpenPipeline)} of open line-item demand, led by strong reorder velocity from ${pack45.TopAccount} and ${daypack.TopAccount}.`,
        `Two cost dynamics shape negotiations on Highland products this quarter. First, raw 800-fill RDS-certified goose down prices rose 7.4% year-over-year, compressing Down Sleeping Bag gross margin to ${percent(bag.GrossMargin)} unless retailers commit to 25-unit preseason bookings 30 days ahead of ship date. Second, the Daypack 22L shares anodized buckle hardware with the Trailhead 45L Pack, allowing Highland to hold a 14-day turnaround and a catalog-best ${percent(daypack.GrossMargin)} gross margin—ideal for Education, Nonprofit, and Hospitality accounts seeking rapid replenishment.`,
        `Quality returns on Highland packs remain consistently low (${percent(daypack.DefectRate, 1)} on Daypack 22L and ${percent(pack45.DefectRate, 1)} on Trailhead 45L Pack), while zipper-snag tickets on the Down Sleeping Bag account for most of its ${percent(bag.DefectRate, 1)} defect rate. Representatives working stalled or price-sensitive deals can use Highland's 30-unit Trailhead MOQ as a low-friction entry point to reactivate quiet buyers before pitching larger shelter commitments.`,
      ],
    },
    {
      Id: 'vnd.kestrel',
      Name: 'Kestrel Alpine Hardware',
      Location: 'Golden, CO',
      Specialty: 'Carbon Trekking Poles & Backcountry Cooking Systems',
      SlaScore: 0.96,
      AvgLeadTimeDays: 20,
      Products: ['Trekking Poles (pair)', 'Camp Stove Kit'],
      OpenPipeline: poles.OpenPipeline + stove.OpenPipeline,
      Paragraphs: [
        `Kestrel Alpine Hardware supplies Summit Gear Co.'s high-attach backcountry hardware out of Golden, Colorado: Trekking Poles (pair) at ${money(poles.UnitPrice)} wholesale (${percent(poles.GrossMargin)} gross margin) and the Camp Stove Kit at ${money(stove.UnitPrice)} (${percent(stove.GrossMargin)} margin). Although individual unit prices sit below tents and down bags, Kestrel lines contribute ${money(poles.OpenPipeline + stove.OpenPipeline)} across ${(poles.OpenUnits + stove.OpenUnits).toLocaleString('en-US')} open units and boast the fastest inventory turns in the wholesale catalog.`,
        `Operational risk differs sharply between Kestrel's two SKUs. Carbon-lock Trekking Poles (pair) clear assembly in ${poles.LeadTimeDays} days with the lowest defect rate across all eight products (${percent(poles.DefectRate, 1)}), making them virtually friction-free for drop-ship or multi-store retail rollouts. By contrast, Camp Stove Kit regulators undergo mandatory piezoelectric igniter and pressure-valve QA batches that extend lead time to ${stove.LeadTimeDays} days and raise the defect rate to ${percent(stove.DefectRate, 1)}; reps should avoid promising sub-three-week delivery on stove orders exceeding 100 kits.`,
        `Commercial analytics show that retail accounts purchasing Camp Stove Kits alongside Ridge 2P Tents renew at noticeably higher rates because storefront end-caps convert bundled weekend kits at point of sale. In particular, ${poles.TopAccount} and ${stove.TopAccount} use Kestrel hardware to lift average ticket size without tying up display square footage, giving AEs a clean margin-accretive upsell during final proposal reviews.`,
      ],
    },
  ];

  const spotlightIds = new Set<string>();
  const spotlightAccounts: Account[] = [];
  for (const candidate of [flagshipAccount, criticalAccount, healthyAccount]) {
    if (candidate && !spotlightIds.has(candidate.Id)) {
      spotlightIds.add(candidate.Id);
      spotlightAccounts.push(candidate);
    }
  }
  const accounts = spotlightAccounts.map((acc) =>
    buildAccountBrief(acc, org, userById.get(acc.OwnerId)?.Name ?? 'Account Executive', todayStr),
  );

  const webinar = org.Campaign.find((c) => c.Name === 'Spring Trail Webinar') ?? org.Campaign[0]!;
  const lowOpenEmail =
    org.EmailSend.find((e) => e.Subject.startsWith('LAST CHANCE')) ?? org.EmailSend[0]!;
  const jordan = org.Lead.find((l) => l.Name === 'Jordan Park') ?? org.Lead[0]!;

  const totalOpenPipeline = matrix.reduce((s, r) => s + r.OpenPipeline, 0);
  const shelterPipeline = summit.OpenPipeline + ridge.OpenPipeline;
  const hardwareAndDaypackUnits = poles.OpenUnits + stove.OpenUnits + daypack.OpenUnits;

  const matrixCommentary = [
    `Across all eight wholesale SKUs, open opportunity line items total ${money(totalOpenPipeline)}, with Cascade shelters alone driving ${money(shelterPipeline)} (${percent(shelterPipeline / Math.max(1, totalOpenPipeline))}) of quoted revenue despite carrying the longest vendor lead times (${ridge.LeadTimeDays} to ${summit.LeadTimeDays} days) and the tightest gross margins (${percent(ridge.GrossMargin)} to ${percent(summit.GrossMargin)}). By contrast, high-margin accessories—led by Daypack 22L (${percent(daypack.GrossMargin)}), Trekking Poles (pair) (${percent(poles.GrossMargin)}), and Storm Shell Jacket (${percent(shell.GrossMargin)})—ship in 14 to 28 days and collectively account for ${hardwareAndDaypackUnits.toLocaleString('en-US')} open units with defect rates under 1.0%.`,
    `When reviewing overdue deals (${stalledOpps.length} open opportunities currently past target close date) or negotiating volume discounts on flagship accounts like ${flagshipAccount?.Name ?? 'Alpine'}, reps should check vendor lead-time exposure before quoting firm arrival dates. Shifting 15% of discount pressure into bundled Kestrel or Highland high-margin lines keeps blended deal gross margin above 47% while shortening partial shipment delivery to two weeks.`,
  ];

  const lowOpenRate = lowOpenEmail.Opens / Math.max(1, lowOpenEmail.Delivered);

  const marketingMemo = {
    Id: 'brief.marketing.pipeline-sync',
    Title: 'Demand Gen & Sales Handoff Memo',
    Subtitle:
      'Cross-cloud notes linking campaign ROI, email deliverability, and unworked inbound leads',
    Paragraphs: [
      `Q3 pipeline attribution highlights a sharp divergence between high-spend awareness events and targeted retail partner outreach. Specifically, the "${webinar.Name}" campaign spent ${money(webinar.ActualCost)} against a ${money(webinar.Budget)} budget yet yielded only ${webinar.LeadsGenerated} leads (${money(Math.round(webinar.ActualCost / Math.max(1, webinar.LeadsGenerated)))} cost per lead) and ${webinar.OpportunitiesWon} closed deal worth ${money(webinar.WonAmount)}. Meanwhile, the "${lowOpenEmail.Subject}" email blast saw opens collapse to ${percent(lowOpenRate, 1)} (${lowOpenEmail.Clicks.toLocaleString('en-US')} clicks out of ${lowOpenEmail.Delivered.toLocaleString('en-US')} delivered), confirming that aggressive promotional phrasing triggers spam-folder filtering among wholesale buyers.`,
      `On the Sales Development side, rapid lead follow-up remains the quickest way to recover wasted acquisition spend. For example, ${jordan.Name} (${jordan.Title} at ${jordan.Company}) arrived as a ${jordan.Rating}-rated ${jordan.LeadSource} lead on ${formatDate(jordan.CreatedDate)} and is still sitting in "${jordan.Status}" status with no recorded outreach. Pairing immediate SDR outreach on uncontacted webinar leads with calm, product-specific wholesale price sheets—highlighting fast-ship Daypack 22L and Trekking Poles bundles—gives both clouds a measurable lift without increasing ad spend.`,
    ],
  };

  return { vendors, accounts, matrix, matrixCommentary, marketingMemo };
}
