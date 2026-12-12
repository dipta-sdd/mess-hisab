@php
    $s = $r['summary'];
    $next = $r['next_month'];
    $isPreview = isset($r['preview']);
    $members = $r['members'];
    $bd = $r['breakdown'];
    $cashInHand = $r['cash']['in_hand_paisa'];
    $thisName = $monthName($r['month']['starts_on']);
    // Plain numbers inside tables (the "Tk" is said once in the heading).
    $n = fn (int $paisa) => str_replace(['Tk', "\u{00A0}"], '', $tk($paisa));
    $sum = fn (string $key) => collect($members)->sum($key);
    $creditTotal = collect($members)->where('balance_paisa', '>', 0)->sum('balance_paisa');
    $dueTotal = -collect($members)->where('balance_paisa', '<', 0)->sum('balance_paisa');
    $colW = round(66 / (count($members) + 1), 1);
@endphp
<html>
<head>
<style>
    body { font-family: dejavusans; font-size: 9.5pt; color: #1f2933; }
    h1 { font-size: 19pt; margin: 2pt 0 0; color: #0f3d5c; }
    h2 { font-size: 11.5pt; margin: 16pt 0 6pt; color: #0f3d5c; border-bottom: 1px solid #0f3d5c; padding-bottom: 3pt; }
    .muted { color: #6b7785; }
    .head td { vertical-align: bottom; line-height: 1.5; }
    table { border-collapse: collapse; width: 100%; }
    .grid th { background: #eef2f6; font-size: 8.5pt; text-align: right; padding: 5pt 6pt; color: #3d4852; vertical-align: bottom; }
    .grid th.l, .grid td.l { text-align: left; }
    .grid td { text-align: right; padding: 5pt 6pt; white-space: nowrap; border-bottom: 1px solid #e3e8ed; }
    .grid tr.total td { background: #f6f8fa; font-weight: bold; border-top: 1px solid #9aa5b1; }
    .due { color: #b42318; font-weight: bold; }
    .credit { color: #067647; font-weight: bold; }
    .note { margin-top: 5pt; font-size: 8pt; color: #6b7785; }
    .step { font-size: 8pt; color: #0f3d5c; background: #e6f1fb; padding: 1pt 6pt; }
    .preview { border: 1px solid #b54708; background: #fffaeb; color: #93370d; padding: 7pt 9pt; margin-bottom: 10pt; font-size: 9pt; }
    .gap { border-top: 2px dashed #9aa5b1; margin: 16pt 0 0; height: 1pt; }
    .foot { margin-top: 20pt; font-size: 8pt; color: #8a94a0; border-top: 1px solid #e3e8ed; padding-top: 6pt; }
</style>
</head>
<body>
@if ($isPreview)
    <div class="preview">
        <b>PREVIEW &ndash; this month is not closed.</b> Nothing has been saved; the figures are as they stand today and can still change.
        @foreach ($warnings as $w) <br>&bull; {{ $w }} @endforeach
    </div>
@endif

<table class="head">
    <tr>
        <td>
            <div class="muted">{{ $r['mess']['name'] }}</div>
            <h1>{{ $thisName }} report @if ($isPreview) <span style="color:#b54708;">(preview)</span>@endif</h1>
        </td>
        <td style="text-align: right;" class="muted">
            {{ $day($r['month']['starts_on']) }} – {{ $day($r['month']['ends_on']) }}<br>
            {{ $s['member_count'] }} members · {{ $s['expense_count'] }} expenses<br>
            @if ($r['month']['closed_at']) Closed {{ $day($r['month']['closed_at']) }} @endif
        </td>
    </tr>
</table>

{{-- Step 1: the month's expense, each person's share --}}
<h2><span class="step">Step 1</span> &nbsp;{{ $thisName }}: total expense and each person's share <span class="muted" style="font-weight: normal;">(Tk)</span></h2>
<table class="grid">
    <tr>
        <th class="l" style="width: 34%;"></th>
        @foreach ($members as $m) <th style="width: {{ $colW }}%;">{{ $m['display_name'] }}</th> @endforeach
        <th style="width: {{ $colW }}%;">Total</th>
    </tr>
    @foreach ($bd['lines'] as $line)
        <tr>
            <td class="l">{{ $line['name'] }}</td>
            @foreach ($members as $m) <td>{{ $n($line['shares'][$m['member_id']] ?? 0) }}</td> @endforeach
            <td>{{ $n($line['total_paisa']) }}</td>
        </tr>
    @endforeach
    @if (collect($bd['rounding'])->contains(fn ($v) => $v !== 0))
        <tr>
            <td class="l muted">Rounding to whole taka</td>
            @foreach ($members as $m) <td class="muted">{{ $n($bd['rounding'][$m['member_id']] ?? 0) }}</td> @endforeach
            <td class="muted">{{ $n(array_sum($bd['rounding'])) }}</td>
        </tr>
    @endif
    <tr class="total">
        <td class="l">= Each person's share</td>
        @foreach ($members as $m) <td>{{ $n($m['share_paisa']) }}</td> @endforeach
        <td>{{ $n($s['charged_paisa']) }}</td>
    </tr>
</table>
<div class="note">Total spent this month: {{ $tk($s['expenses_paisa']) }}.</div>

{{-- Step 2: what each person paid, then the result --}}
<h2><span class="step">Step 2</span> &nbsp;{{ $thisName }}: what each person paid, then the result <span class="muted" style="font-weight: normal;">(Tk)</span></h2>
<table class="grid">
    <tr>
        <th class="l" style="width: 34%;"></th>
        @foreach ($members as $m) <th style="width: {{ $colW }}%;">{{ $m['display_name'] }}</th> @endforeach
        <th style="width: {{ $colW }}%;">Total</th>
    </tr>
    <tr>
        <td class="l">Carried in from last month</td>
        @foreach ($members as $m) <td>{{ $n($m['carry_in_paisa']) }}</td> @endforeach
        <td>{{ $n($sum('carry_in_paisa')) }}</td>
    </tr>
    <tr>
        <td class="l">+ Paid to the manager</td>
        @foreach ($members as $m) <td>{{ $n($m['paid_paisa']) }}</td> @endforeach
        <td>{{ $n($s['paid_paisa']) }}</td>
    </tr>
    <tr>
        <td class="l">+ Spent from own pocket</td>
        @foreach ($members as $m) <td>{{ $n($m['spent_paisa']) }}</td> @endforeach
        <td>{{ $n($s['spent_paisa']) }}</td>
    </tr>
    <tr>
        <td class="l">&minus; Own share (step 1)</td>
        @foreach ($members as $m) <td>{{ $n($m['share_paisa']) }}</td> @endforeach
        <td>{{ $n($s['charged_paisa']) }}</td>
    </tr>
    @if ($s['shared_extra_paisa'] > 0)
        <tr>
            <td class="l">+ Spare cash shared at close</td>
            @foreach ($members as $m) <td>{{ $n($m['shared_extra_paisa'] ?? 0) }}</td> @endforeach
            <td>{{ $n($s['shared_extra_paisa']) }}</td>
        </tr>
    @endif
    <tr class="total">
        <td class="l">= {{ $thisName }} balance</td>
        @foreach ($members as $m)
            <td>
                @if ($m['balance_paisa'] < 0) <span class="due">Due {{ $n(-$m['balance_paisa']) }}</span>
                @elseif ($m['balance_paisa'] > 0) <span class="credit">Credit {{ $n($m['balance_paisa']) }}</span>
                @else Settled @endif
            </td>
        @endforeach
        <td>{{ $n($creditTotal - $dueTotal) }}</td>
    </tr>
</table>
<div class="note">
    Total credit {{ $tk($creditTotal) }}, total due {{ $tk($dueTotal) }}.
    @if ($creditTotal - $dueTotal === $cashInHand)
        The difference is the {{ $tk($cashInHand) }} cash the manager holds, which belongs to the members.
    @else
        The manager holds {{ $tk($cashInHand) }} in cash.
        @if ($r['cash']['unpaid_fixed_bills_paisa'] > 0)
            {{ $tk($r['cash']['unpaid_fixed_bills_paisa']) }} of bills were charged but not paid out.
        @endif
    @endif
</div>

@if ($next)
@php $nextName = $monthName($next['month']['starts_on']); @endphp
<div class="gap"></div>
<h2><span class="step">Step 3</span> &nbsp;{{ $nextName }} starts: new bills, then what each person pays <span class="muted" style="font-weight: normal;">(Tk)@if ($next['fixed_deadline']) · pay by {{ $day($next['fixed_deadline']) }}@endif</span></h2>
<table class="grid">
    <tr>
        <th class="l" style="width: 34%;"></th>
        @foreach ($next['rows'] as $row) <th style="width: {{ $colW }}%;">{{ $row['display_name'] }}</th> @endforeach
        <th style="width: {{ $colW }}%;">Total</th>
    </tr>
    @foreach ($nextColumns as $col)
        <tr>
            <td class="l">{{ $col['name'] }}</td>
            @php $rowTotal = 0; @endphp
            @foreach ($next['rows'] as $row)
                @php $a = collect($row['by_category'])->firstWhere('category_id', $col['id'])['amount_paisa'] ?? 0; $rowTotal += $a; @endphp
                <td>{{ $n($a) }}</td>
            @endforeach
            <td>{{ $n($rowTotal) }}</td>
        </tr>
    @endforeach
    <tr class="total">
        <td class="l">= {{ $nextName }} bills</td>
        @foreach ($next['rows'] as $row) <td>{{ $n(collect($row['by_category'])->sum('amount_paisa')) }}</td> @endforeach
        <td>{{ $n(collect($next['rows'])->sum(fn ($row) => collect($row['by_category'])->sum('amount_paisa'))) }}</td>
    </tr>
    <tr>
        <td class="l">&minus; {{ $thisName }} credit / + {{ $thisName }} due</td>
        @foreach ($next['rows'] as $row) <td>{{ $n($row['last_month_due_paisa'] - $row['last_month_credit_paisa']) }}</td> @endforeach
        <td>{{ $n(collect($next['rows'])->sum(fn ($row) => $row['last_month_due_paisa'] - $row['last_month_credit_paisa'])) }}</td>
    </tr>
    <tr class="total">
        <td class="l">= To pay in {{ $nextName }}</td>
        @foreach ($next['rows'] as $row) <td>{{ $n($row['total_paisa']) }}</td> @endforeach
        <td>{{ $n(collect($next['rows'])->sum('total_paisa')) }}</td>
    </tr>
</table>
<div class="note">A minus in the credit / due line is credit left over from {{ $thisName }}; it is taken off what the person pays. @if ($isPreview) Estimate: based on today's figures and the bills entered for the preview.@endif</div>
@endif

{{-- Bottom: every expense, with the date and where the money came from --}}
<pagebreak />
<h2 style="margin-top: 0;">Every expense in {{ $thisName }} <span class="muted" style="font-weight: normal;">· {{ $tk($s['expenses_paisa']) }} in total</span></h2>
<table class="grid">
    <tr>
        <th class="l" style="width: 14%;">Date</th>
        <th class="l" style="width: 16%;">Category</th>
        <th class="l">Note</th>
        <th style="width: 15%;">Amount</th>
        <th class="l" style="width: 29%;">Money came from</th>
    </tr>
    @foreach ($r['expenses'] as $e)
        <tr>
            <td class="l">{{ $day($e['spent_on']) }}</td>
            <td class="l">{{ $e['category'] ?: 'Other' }}</td>
            <td class="l muted" style="white-space: normal;">{{ $e['note'] }}</td>
            <td>{{ $n($e['amount_paisa']) }}</td>
            <td class="l" style="white-space: nowrap;">{{ $e['paid_by'] === 'cash' ? 'Mess cash' : ($e['payer_name'] ?: 'A member').' (own pocket)' }}</td>
        </tr>
    @endforeach
    @if (count($r['expenses']) === 0)
        <tr><td class="l muted" colspan="5">No expenses this month.</td></tr>
    @endif
    <tr class="total">
        <td class="l" colspan="3">Total · from mess cash {{ $tk($s['cash_spent_paisa']) }}, from own pockets {{ $tk($s['spent_paisa']) }}</td>
        <td>{{ $n($s['expenses_paisa']) }}</td>
        <td></td>
    </tr>
</table>

@if (count($r['payments']) > 0)
<h2>Money paid to the manager in {{ $thisName }} <span class="muted" style="font-weight: normal;">· {{ $tk($s['paid_paisa']) }} in total</span></h2>
<table class="grid">
    <tr><th class="l" style="width: 15%;">Date</th><th class="l">Member</th><th class="l">Note</th><th style="width: 15%;">Amount</th></tr>
    @foreach ($r['payments'] as $p)
        <tr>
            <td class="l">{{ $day($p['paid_on']) }}</td>
            <td class="l">{{ $p['display_name'] }}</td>
            <td class="l muted" style="white-space: normal;">{{ $p['note'] }}</td>
            <td>{{ $n($p['amount_paisa']) }}</td>
        </tr>
    @endforeach
</table>
@endif

<div class="foot">Mess Hisab · generated {{ now()->format('j M Y, g:i A') }}</div>
</body>
</html>
