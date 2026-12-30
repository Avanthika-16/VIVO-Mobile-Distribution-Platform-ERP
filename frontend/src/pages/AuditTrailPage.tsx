import React from 'react';
import { Layout } from '../components/Layout';
import { AuditLogsPanel } from '../components/AuditLogsPanel';

export function AuditTrailPage() {
  return (
    <Layout title="Audit Trail" breadcrumb={['Administration', 'Audit Trail']}>
      <AuditLogsPanel />
    </Layout>
  );
}
