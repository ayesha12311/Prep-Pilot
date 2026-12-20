import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Button, Card, EmptyState, PageHeader, StatusBadge, buttonClass } from '../HumanUI';

afterEach(cleanup);

const Icon = (props) => <svg data-testid="icon" {...props} />;

describe('PageHeader', () => {
  it('renders the title as the level-1 heading with description, icon and actions', () => {
    render(
      <PageHeader
        title="Interviewer Slots"
        description="Publish times."
        icon={Icon}
        actions={<button type="button">Create New Slot</button>}
      />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Interviewer Slots' })).toBeTruthy();
    expect(screen.getByText('Publish times.')).toBeTruthy();
    expect(screen.getByTestId('icon')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create New Slot' })).toBeTruthy();
  });

  it('omits optional parts', () => {
    render(<PageHeader title="Only title" />);
    expect(screen.queryByTestId('icon')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Only title' })).toBeTruthy();
  });
});

describe('Card', () => {
  it('renders children, merges class names and forwards props', () => {
    render(<Card aria-label="Panel" className="extra">content</Card>);
    const card = screen.getByLabelText('Panel');
    expect(card.textContent).toBe('content');
    expect(card.className).toMatch(/rounded-2xl/);
    expect(card.className).toMatch(/extra/);
    expect(card.className).toMatch(/p-5/);
  });

  it('supports a custom element and no padding', () => {
    render(<Card as="section" padded={false} aria-label="Sec">x</Card>);
    const el = screen.getByLabelText('Sec');
    expect(el.tagName).toBe('SECTION');
    expect(el.className).not.toMatch(/p-5/);
  });
});

describe('StatusBadge', () => {
  it('shows its text and tone', () => {
    render(<StatusBadge tone="success">open</StatusBadge>);
    const badge = screen.getByText('open');
    expect(badge.getAttribute('data-tone')).toBe('success');
    expect(badge.className).toMatch(/emerald/);
  });

  it('falls back to the neutral tone for unknown tones', () => {
    render(<StatusBadge tone="nonsense">x</StatusBadge>);
    expect(screen.getByText('x').getAttribute('data-tone')).toBe('neutral');
  });
});

describe('EmptyState', () => {
  it('renders title, description and action', () => {
    render(
      <EmptyState icon={Icon} title="Nothing here" description="Add one." action={<button type="button">Add</button>} />,
    );
    expect(screen.getByText('Nothing here')).toBeTruthy();
    expect(screen.getByText('Add one.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add' })).toBeTruthy();
  });

  it('renders with a title only', () => {
    render(<EmptyState title="Empty" />);
    expect(screen.getByText('Empty')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('button styles', () => {
  it('buttonClass picks variant and size and falls back for unknown values', () => {
    expect(buttonClass('primary', 'md')).toMatch(/from-violet-600/);
    expect(buttonClass('danger', 'sm')).toMatch(/rose/);
    expect(buttonClass('danger', 'sm')).toMatch(/text-xs/);
    expect(buttonClass('solid', 'sm')).toMatch(/bg-violet-600/);
    expect(buttonClass('nope', 'huge')).toBe(buttonClass('primary', 'md'));
    expect(buttonClass('ghost', 'md', 'w-full')).toMatch(/w-full/);
  });

  it('Button defaults to type=button, fires onClick and respects disabled', () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Go</Button>);
    const button = screen.getByRole('button', { name: 'Go' });
    expect(button.getAttribute('type')).toBe('button');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(<Button type="submit" disabled>Go</Button>);
    expect(screen.getByRole('button', { name: 'Go' }).getAttribute('type')).toBe('submit');
    expect(screen.getByRole('button', { name: 'Go' }).disabled).toBe(true);
  });
});
