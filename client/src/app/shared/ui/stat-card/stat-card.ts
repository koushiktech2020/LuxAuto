import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { StatCardData } from '@app/core/models/dashboard.models';
import { Icon } from '@app/shared/icons/icon';
import { Sparkline } from '@app/shared/ui/sparkline/sparkline';

@Component({
  selector: 'app-stat-card',
  imports: [CurrencyPipe, DecimalPipe, Icon, Sparkline],
  host: { class: 'surface', '[class.highlighted]': 'card().highlighted' },
  templateUrl: './stat-card.html',
  styleUrl: './stat-card.scss',
})
export class StatCard {
  readonly card = input.required<StatCardData>();
}
