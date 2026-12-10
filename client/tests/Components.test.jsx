import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DataTable } from '../src/components/common/DataTable.jsx';
import { Tabs } from '../src/components/common/Tabs.jsx';
import { Alert } from '../src/components/feedback/Alert.jsx';
import { Modal } from '../src/components/feedback/Modal.jsx';

describe('CampusOS Design System Components', () => {
  it('renders Tabs and invokes onChange when clicked', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <Tabs
        items={[
          { id: 'all', label: 'All' },
          { id: 'pending', label: 'Pending' },
        ]}
        activeId="all"
        onChange={onChange}
      />
    );

    await user.click(screen.getByRole('tab', { name: 'Pending' }));
    expect(onChange).toHaveBeenCalledWith('pending');
  });

  it('renders DataTable empty state and loading state', () => {
    const { rerender } = render(
      <DataTable
        columns={[{ key: 'name', header: 'Name' }]}
        rows={[]}
        emptyTitle="Nothing here yet"
      />
    );
    expect(screen.getByText('Nothing here yet')).toBeInTheDocument();

    rerender(<DataTable columns={[{ key: 'name', header: 'Name' }]} rows={[]} loading />);
    expect(screen.queryByText('Nothing here yet')).not.toBeInTheDocument();
  });

  it('closes Modal on Escape key and renders Alert semantics', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <>
        <Alert variant="error" title="Error Banner">
          Invalid field
        </Alert>
        <Modal isOpen title="Confirm Action" onClose={onClose}>
          Modal body
        </Modal>
      </>
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Error Banner');
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
