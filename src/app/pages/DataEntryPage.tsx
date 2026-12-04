import { useState } from 'react';
import { PageHead } from '@/app/components/PageHead';
import { Empty } from '@/app/components/ui';
import { BulkEntry } from '@/app/pages/entry/BulkEntry';
import { HistoryTab } from '@/app/pages/entry/HistoryTab';
import { IncEntry } from '@/app/pages/entry/IncEntry';
import { ScalarEntry } from '@/app/pages/entry/ScalarEntry';
import type { PageProps } from '@/app/routes';

type Tab = 'inc' | 'scalar' | 'bulk' | 'history';

export function DataEntryPage(props: PageProps) {
  const { project, go } = props;
  const hasInc = project.instruments.some((i) => i.type === 'INC');
  const hasScalar = project.instruments.some((i) => i.type !== 'INC');
  const [tab, setTab] = useState<Tab>(hasScalar && !hasInc ? 'scalar' : 'inc');
  if (project.instruments.length === 0)
    return (
      <div className="page">
        <PageHead title="Nhập số liệu" />
        <Empty title="Chưa có điểm đo">
          <button className="btn primary" onClick={() => go('instruments')}>
            Khai báo điểm đo
          </button>
        </Empty>
      </div>
    );
  return (
    <div className="page">
      <PageHead title="Nhập số liệu" />
      <div className="tabs">
        <button className={tab === 'inc' ? 'on' : ''} onClick={() => setTab('inc')}>
          Đo nghiêng (inclinometer)
        </button>
        <button className={tab === 'scalar' ? 'on' : ''} onClick={() => setTab('scalar')}>
          Piezometer & mốc lún
        </button>
        <button className={tab === 'bulk' ? 'on' : ''} onClick={() => setTab('bulk')}>
          Nhập file hàng loạt
        </button>
        <button className={tab === 'history' ? 'on' : ''} onClick={() => setTab('history')}>
          Lịch sử & sửa số liệu
        </button>
      </div>
      {tab === 'inc' && <IncEntry {...props} />}
      {tab === 'scalar' && <ScalarEntry {...props} />}
      {tab === 'bulk' && <BulkEntry {...props} />}
      {tab === 'history' && <HistoryTab {...props} />}
    </div>
  );
}
