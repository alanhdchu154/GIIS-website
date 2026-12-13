import React from 'react';
import { HelmetProvider } from 'react-helmet-async';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ParentDashboardDemo from './ParentDashboardDemo';

jest.mock('../../main/Nav', () => () => null);

test.each([
  ['en', /all example data is fictional/i, /Sample Student/i],
  ['zh', /示例数据均为虚构/, /示例学生/],
])('public dashboard uses clearly fictional examples (%s)', (language, disclosure, student) => {
  render(<HelmetProvider><MemoryRouter><ParentDashboardDemo language={language} /></MemoryRouter></HelmetProvider>);
  expect(screen.getAllByText(disclosure).length).toBeGreaterThan(0);
  expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
  expect(screen.getAllByText(student).length).toBeGreaterThan(0);
  expect(screen.getByText('parent@example.com')).toBeInTheDocument();
});
