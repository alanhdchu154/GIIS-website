import React, { useState } from 'react';

export default function CostExplorer({ t, trial, tried, busy }) {
  const [rides, setRides] = useState(8);
  const [tested, setTested] = useState(false);
  const once = 3 * rides;
  const pass = 12 + rides;
  const x = n => 36 + n * 30;
  const y = n => 190 - n * 4.5;
  return <div className="graph">
    <div className="between"><strong>{t('Which bus pass?', '公交卡怎么选？')}</strong>
      <span className="eyebrow">{t('Free activity', '免费体验')}</span></div>
    <div className="fares">
      <span><i />{t('Per ride', '单次票')} · $3 × {rides} <b>${once}</b></span>
      <span><i />{t('Pass', '月票')} · $12 + $1 × {rides} <b>${pass}</b></span>
    </div>
    <svg viewBox="0 0 420 224" role="img" aria-label={t('The two fares are equal at six rides.', '乘坐六次时，两种费用相同。')}>
      {[0, 9, 18, 27, 36].map(value => <g key={value}>
        <line x1={36} x2="397" y1={y(value)} y2={y(value)} stroke="#e1e7ef" />
        <text x="26" y={y(value) + 4} textAnchor="end">${value}</text>
      </g>)}
      {[0, 2, 4, 6, 8, 10, 12].map(value => <text key={value} x={x(value)} y="211" textAnchor="middle">{value}</text>)}
      <line stroke="#a0aec5" strokeDasharray="4 4" x1={x(rides)} x2={x(rides)} y1="12" y2={y(0)} />
      {[[0, 36, once, '#285d9c'], [12, 24, pass, '#b76321']].map(([a,b,n,color]) => <g key={color}>
        <line x1={x(0)} x2={x(12)} y1={y(a)} y2={y(b)} stroke={color} strokeWidth="3" strokeLinecap="round" />
        <circle cx={x(rides)} cy={y(n)} r="5.5" fill={color} stroke="white" strokeWidth="2" />
      </g>)}
    </svg>
    <label className="between" htmlFor="rides">{t('Rides this month', '本月乘车次数')}<strong>{rides}</strong></label>
    <input id="rides" type="range" min="1" max="12" value={rides} onChange={e => setRides(Number(e.target.value))}/>
    <button className="try" type="button" disabled={busy} data-testid="trial"
      onClick={() => { setTested(true); if (!tried) trial(); }}>
      {t('Check which option is cheaper', '看看哪种更划算')} <span>→</span>
    </button>
    {tested && <p className="conclusion" aria-live="polite">{once === pass
      ? t('Both cost $18. This is the break-even point.', '两种方式同样花费 18 美元。这就是费用相同的临界点。')
      : t((once < pass ? 'Single rides save $' : 'The pass saves $') + Math.abs(once-pass) + ' this month.',
        (once < pass ? '选单次票' : '选月票') + '，这个月能省 ' + Math.abs(once-pass) + ' 美元。')}</p>}
  </div>;
}
