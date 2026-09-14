# Low-fidelity reference layouts

Designed before the high-fidelity implementation. Frame order is semantic reading order; RTL mirrors the flow through logical CSS.

## Guest / mobile

```
[Venue brand]                   [العربية]
[Table 12 · Courtyard]           [Help]
[Shared food photograph]
[One table. Every kitchen.]
[Search menus........................]
[Cuisine filter][Dietary filter]
[Kitchen logo · status · ETA]
[Product row: name/labels/price] [+]
[Kitchen 2 ...]
[Sticky basket: count · total →]
```

Desktop retains this order with a persistent basket column. Product detail becomes a modal on desktop and a full-width bottom sheet on mobile, with modifiers, notes and a persistent add action. Basket shows vendor subtotals, included VAT, service fee and final total separately.

## Kitchen / tablet

```
[Kitchen identity] [Connectivity] [Sound] [Pause]
[New count] [Preparing count] [Ready count]
[Ticket: # / table / elapsed]
[Item · modifiers · notes]
[Next status action] [Reject if new]
```

## Operations / desktop

```
[Venue / navigation] | [Live service · day] [Device health]
                    | [Sales] [Orders] [Multi-vendor] [Alerts]
                    | [Order search / vendor/status filters]
                    | [Order / table / kitchens / status / total]
                    | [Selection opens accessible detail drawer]
```

## Vendor / desktop or tablet

```
[Vendor / navigation] | [Service status / ETA / pause]
                     | [Menu categories] [New item]
                     | [Bilingual product / price / availability / edit]
```

## Payments and settlement / desktop

```
[Settings navigation] | [Provider / Test-live / merchant identity]
                      | [Secret configured status / Replace]
                      | [Methods / Fees / Settlement model]
                      | [Observed activation gates] [Validate]
[Daily statement]     | [Capture - refunds = vendor net + venue]
                      | [Vendor gross / refunds / commission / net]
                      | [Difference] [Export] [Close period]
```

All frames also need loading, empty, error, offline and partial outcomes, with feedback next to the triggering action. Financial confirmation includes reason and irreversible-effect wording. Prototype sample data must be visibly identified and excluded from release routes before production.
