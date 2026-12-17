import { formatToday } from '../lib/format';

interface OverviewProps {
  total: number;
  today: number;
  pending: number;
  locations: number;
  now: number;
}

export function Overview({ total, today, pending, locations, now }: OverviewProps) {
  const stats = [
    { label: 'Notes logged', short: 'Notes', value: total },
    { label: 'Logged today', short: 'Today', value: today },
    { label: 'Waiting to sync', short: 'To sync', value: pending, highlight: pending > 0 },
    { label: 'Locations', short: 'Locations', value: locations },
  ];

  return (
    <section className="overview" id="top" aria-labelledby="overview-title">
      <div className="container overview-inner">
        <div className="overview-copy">
          <p className="eyebrow">
            <span className="eyebrow-line" aria-hidden />
            Site log · {formatToday(new Date(now))}
          </p>
          <h1 id="overview-title">
            Good work leaves <em>a paper trail.</em>
          </h1>
          <p className="overview-lede">
            Capture what matters on site. Notes save to this device first and sync when
            you&rsquo;re back in range.
          </p>
        </div>

        <dl className="stats">
          {stats.map((stat) => (
            <div key={stat.label} className={`stat${stat.highlight ? ' is-highlight' : ''}`}>
              <dt>
                <span className="stat-label">{stat.label}</span>
                <span className="stat-label-short" aria-hidden>
                  {stat.short}
                </span>
              </dt>
              <dd>{stat.value.toLocaleString()}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
