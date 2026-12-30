import app from './app';
import { config } from './config';
import { prisma } from './prisma';

const server = app.listen(config.port, () => {
  console.log(`🚀 Vivo Mobile Distribution ERP API running on http://localhost:${config.port}`);
  console.log(`📚 Swagger API Docs available at http://localhost:${config.port}/api/docs`);
});

const shutdown = async () => {
  console.log('Shutting down server...');
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
