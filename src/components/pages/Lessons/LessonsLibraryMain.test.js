import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import LessonsLibraryMain from './LessonsLibraryMain';

const manifest = {
  by_course: {
    'Algebra I': [
      {
        course: 'Algebra I',
        module_number: 1,
        module_title: 'Variables and Expressions',
        youtube_id: 'abc123',
        embed_url: 'https://www.youtube.com/embed/abc123',
      },
    ],
  },
};

beforeEach(() => {
  document.body.style.overflow = '';
  document.body.style.paddingRight = '';
  document.body.style.position = '';
  global.fetch = jest.fn(() => Promise.resolve({
    ok: true,
    json: () => Promise.resolve(manifest),
  }));
});

afterEach(() => {
  jest.restoreAllMocks();
  document.body.style.overflow = '';
});

function renderLibrary() {
  return render(
    <HelmetProvider>
      <MemoryRouter>
        <LessonsLibraryMain language="en" toggleLanguage={() => {}} />
      </MemoryRouter>
    </HelmetProvider>,
  );
}

async function openModal() {
  const card = await screen.findByRole('button', { name: /Variables and Expressions/i });
  card.focus();
  fireEvent.click(card);
  const dialog = await screen.findByRole('dialog');
  return { card, dialog };
}

test('video modal exposes dialog semantics and locks body scroll', async () => {
  renderLibrary();
  const { dialog } = await openModal();

  expect(dialog).toHaveAttribute('aria-modal', 'true');
  expect(dialog).toHaveAttribute('aria-labelledby', 'lessons-video-modal-title');
  expect(document.getElementById('lessons-video-modal-title')).toHaveTextContent('Algebra I');
  expect(document.body.style.overflow).toBe('hidden');
  expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
});

test.each([
  ['close button', async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  }],
  ['Escape', async () => {
    fireEvent.keyDown(window, { key: 'Escape' });
  }],
  ['backdrop', async () => {
    const dialog = screen.getByRole('dialog');
    fireEvent.click(dialog.parentElement);
  }],
])('closing via %s restores body scroll and returns focus to the lesson card', async (_label, close) => {
  renderLibrary();
  const { card } = await openModal();
  expect(document.body.style.overflow).toBe('hidden');

  await close();

  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(document.body.style.overflow).toBe('');
  expect(card).toHaveFocus();
});

test('clicking inside the dialog does not close it', async () => {
  renderLibrary();
  const { dialog } = await openModal();
  fireEvent.click(dialog);
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(document.body.style.overflow).toBe('hidden');
});
