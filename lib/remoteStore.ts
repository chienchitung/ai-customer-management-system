import { Customer } from '../types';
import { CustomerRow, fromRow, toRow } from './customerRow';
import { supabase } from './supabase';

const COLUMNS = 'id,name,company,email,status,deal_value,deal_currency,last_contact,next_action,products,meetings,key_contacts,pain_points,competitors,closed_reason,status_history,interactions,created_at';

export const fetchCustomers = async (): Promise<Customer[]> => {
  const { data, error } = await supabase!.from('customers').select(COLUMNS).order('updated_at', { ascending: false });
  if (error) throw error;
  return (data as CustomerRow[]).map(fromRow);
};

export const upsertCustomers = async (customers: Customer[]) => {
  if (!customers.length) return;
  const { error } = await supabase!.from('customers').upsert(customers.map(toRow), { onConflict: 'owner_id,id', defaultToNull: false });
  if (error) throw error;
};

export const deleteCustomers = async (ids: string[]) => {
  if (!ids.length) return;
  const { error } = await supabase!.from('customers').delete().in('id', ids);
  if (error) throw error;
};
