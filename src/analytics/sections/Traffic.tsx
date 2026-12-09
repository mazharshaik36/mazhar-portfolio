import type { IntelligenceReport } from '../../../shared/intelligence';
import { RankChart, SourceComparison } from '../Charts';
import { useReport } from '../client';
import type { SectionProps } from '../client';
import { StateMessage } from '../ui';

export default function Traffic(props: SectionProps) {
  const { data, loading, error } = useReport<IntelligenceReport>('report', props);
  if (!data) return <StateMessage loading={loading} error={error} />;
  const { charts } = data;
  return (
    <div className="intelligence-stack">
      <div className="intelligence-two-columns">
        <RankChart title="Traffic source distribution" data={charts.traffic} sessions showPercent />
        <RankChart
          title="Country distribution"
          data={charts.countries}
          countries
          sessions
          showPercent
        />
        <RankChart title="Device distribution" data={charts.devices} sessions showPercent />
        <RankChart title="Browser distribution" data={charts.browsers} sessions showPercent />
      </div>
      <SourceComparison rows={data.sources} />
      <div className="intelligence-two-columns">
        <RankChart
          title="Hourly traffic (IST)"
          caption="Page views by local hour"
          data={charts.hourly}
        />
        <RankChart
          title="Weekday traffic (IST)"
          caption="Page views by local weekday"
          data={charts.daily}
        />
      </div>
    </div>
  );
}
