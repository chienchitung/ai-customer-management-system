import React from 'react';
import KanbanBoard from './KanbanBoard';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { CustomerDashboardProps, CustomerList } from './customers/CustomerList';

const CustomerDashboard: React.FC<CustomerDashboardProps> = (props) => {
  // Kanban isn't practical on phones (and its toggle is hidden there), so phones always get the list.
  const isPhone = useMediaQuery('(max-width: 639px)');
  if (props.viewMode === 'kanban' && !isPhone) {
    return <KanbanBoard 
      customers={props.customers} 
      onMoveCustomer={props.onMoveCustomer}
      language={props.language}
      onEditCustomer={props.onEditCustomer}
      onOpenAddCustomerModal={props.onOpenAddCustomerModal}
      selectedCustomerId={props.selectedCustomer?.id || null}
      onSelectCustomer={props.onSelectCustomer}
    />;
  }
  return <CustomerList {...props} />;
};

export default CustomerDashboard;
