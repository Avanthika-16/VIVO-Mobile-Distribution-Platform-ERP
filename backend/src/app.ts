import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import { config } from './config';
import { requestIdMiddleware } from './middleware/auth';
import { errorHandler } from './middleware/error';
import { openApiSpec } from './swagger';
import authRoutes from './routes/auth.routes';
import setupRoutes from './routes/setup.routes';
import inventoryRoutes from './routes/inventory.routes';
import posRoutes from './routes/pos.routes';
import wholesaleRoutes from './routes/wholesale.routes';
import operationsRoutes from './routes/operations.routes';
import invoicesRoutes from './routes/invoices.routes';
import reportsRoutes from './routes/reports.routes';
import commandRoutes from './routes/command.routes';
import distributionRoutes from './routes/distribution.routes';

const app = express();

app.use(helmet());
app.use(cors({ origin: config.corsOrigin, credentials: true }));
app.use(express.json({ limit: '5mb' }));
app.use(morgan('dev'));
app.use(requestIdMiddleware);

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'Vivo Mobile Distribution ERP API',
    version: '2.0.0',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

app.use('/api/auth', authRoutes);
app.use('/api', setupRoutes);
app.use('/api', inventoryRoutes);
app.use('/api', posRoutes);
app.use('/api', wholesaleRoutes);
app.use('/api', operationsRoutes);
app.use('/api', invoicesRoutes);
app.use('/api', reportsRoutes);
app.use('/api', commandRoutes);
app.use('/api', distributionRoutes);

app.use(errorHandler);

export default app;
