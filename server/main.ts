import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';

import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    abortOnError: process.env.NODE_ENV !== 'development',
  });

  const logger = new Logger('Bootstrap');
  const port = Number(process.env.PORT || '3000');

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // CORS
  app.enableCors();

  // Static file serving: uploads
  const uploadDir = process.env.UPLOAD_DIR || './uploads';
  app.useStaticAssets(join(process.cwd(), uploadDir), {
    prefix: '/uploads',
  });

  // SPA fallback: serve client dist
  const clientDist = join(process.cwd(), 'dist/client');
  app.useStaticAssets(clientDist);
  app.use((req, res, next) => {
    const path = req.url.split('?')[0];
    if (path.startsWith('/api') || path.startsWith('/uploads')) {
      return next();
    }
    res.sendFile(join(clientDist, 'index.html'), (err) => {
      if (err) next();
    });
  });

  await app.listen(port, process.env.HOST || '0.0.0.0');
  logger.log(`Server running on port ${port}`);
  logger.log(`API endpoints ready at http://localhost:${port}/api`);
}

bootstrap();
