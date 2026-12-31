<script lang="ts">
	import { Card, CardContent, CardHeader, CardTitle } from '#lib/components/ui/card/index.ts';
	import {
		Select,
		SelectContent,
		SelectItem,
		SelectTrigger,
		SelectValue,
	} from '#lib/components/ui/select/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';

	type Props = {
		isPreOrder?: boolean;
		daysToShip?: string;
		condition?: 'NEW' | 'USED';
		disabled?: boolean;
	};

	let {
		isPreOrder = $bindable<boolean>(false),
		daysToShip = $bindable<string>(''),
		condition = $bindable<'NEW' | 'USED'>('NEW'),
		disabled = false,
	}: Props = $props();

	const inputClass =
		'flex h-8 w-full rounded-lg border border-border bg-white px-2.5 py-1 text-sm text-foreground shadow-xs transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-card';

	function handlePreOrderChange(next: string | string[] | undefined) {
		const nextPreOrder = next === 'yes';
		isPreOrder = nextPreOrder;
		if (!nextPreOrder) {
			daysToShip = '';
		}
	}

	function handleConditionChange(next: string | string[] | undefined) {
		if (next === 'NEW' || next === 'USED') {
			condition = next;
		}
	}
</script>

<Card>
	<CardHeader>
		<CardTitle>Lainnya</CardTitle>
	</CardHeader>
	<CardContent class="space-y-6">
		<div class="space-y-2">
			<p id="shopee-pre-order-label" class="text-sm font-medium">Pre-Order</p>
			<Select
				type="single"
				value={isPreOrder ? 'yes' : 'no'}
				onValueChange={handlePreOrderChange}
				disabled={disabled}
			>
				<SelectTrigger class="w-full sm:w-60" aria-labelledby="shopee-pre-order-label">
					<SelectValue placeholder="Pilih Pre-Order" />
				</SelectTrigger>
				<SelectContent>
					<SelectItem value="no" label="Tidak" />
					<SelectItem value="yes" label="Ya" />
				</SelectContent>
			</Select>
			{#if isPreOrder}
				<div class="space-y-1.5 pt-2">
					<Label for="shopee-days-to-ship" class="text-sm font-medium">Lama Pengiriman (hari)</Label>
					<Input
						id="shopee-days-to-ship"
						type="number"
						min="3"
						inputmode="numeric"
						placeholder="Contoh: 7"
						value={daysToShip}
						disabled={disabled}
						oninput={(event) => {
							daysToShip = event.currentTarget.value;
						}}
						class={inputClass}
					/>
					<p class="text-xs text-muted-foreground">Minimal 3 hari.</p>
				</div>
			{/if}
		</div>

		<div class="space-y-2">
			<p id="shopee-condition-label" class="text-sm font-medium">Kondisi</p>
			<Select
				type="single"
				value={condition}
				onValueChange={handleConditionChange}
				disabled={disabled}
			>
				<SelectTrigger class="w-full sm:w-60" aria-labelledby="shopee-condition-label">
					<SelectValue placeholder="Pilih Kondisi" />
				</SelectTrigger>
				<SelectContent>
					<SelectItem value="NEW" label="Baru" />
					<SelectItem value="USED" label="Bekas" />
				</SelectContent>
			</Select>
		</div>
	</CardContent>
</Card>
