import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AdmissionsHandoffReceipt from './AdmissionsHandoffReceipt';

const cases = [
  { kind: 'new', awaitingConfirmation: true },
  { kind: 'new', awaitingConfirmation: false },
  { kind: 'transfer', awaitingConfirmation: true },
  { kind: 'transfer', awaitingConfirmation: false },
  { kind: 'consultation', awaitingConfirmation: false },
];

for (const language of ['en', 'zh']) {
  test.each(cases)('receipt for $kind, pending=$awaitingConfirmation is truthful in ' + language, props => {
    const { container } = render(<MemoryRouter><AdmissionsHandoffReceipt language={language} {...props} parentEmail="synthetic@example.invalid"/></MemoryRouter>);
    expect(container.textContent).not.toMatch(/one.business.day|within 24 hours|一个工作日|一個工作日|24\s*小时/i);
    expect(container.textContent).not.toMatch(/staff availability|人员安排|人力安排/i);
    if (props.kind === 'consultation') {
      expect(container.textContent).toMatch(language === 'en' ? /agree on a time/ : /与您确认/);
      expect(container.textContent).not.toMatch(/confirmation email|确认邮件/);
    } else if (props.awaitingConfirmation) {
      expect(container.textContent).toMatch(language === 'en' ? /will be notified and will review/ : /收到通知并审核申请/);
    } else {
      expect(container.textContent).toMatch(language === 'en' ? /our admissions team will review/i : /招生团队会审核/);
    }
    expect(container.textContent).toMatch(language === 'en' ? /No payment before review/ : /审核前不收款/);
    expect(container.textContent).toMatch(language === 'en' ? /already confirmed arrangements remain in effect/ : /已确认的安排仍然有效/);
    expect(screen.getByRole('link', { name: language === 'en' ? 'Try free non-credit algebra practice' : '免费试做非学分代数练习' })).toHaveAttribute('href', language === 'en' ? '/try/algebra/#try-en' : '/try/algebra/#try-zh');
    expect(container.textContent).toContain('synthetic@example.invalid');
  });
}
