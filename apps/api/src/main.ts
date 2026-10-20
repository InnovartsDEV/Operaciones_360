import { HttpAdapterHost, NestFactory, Reflector } from '@nestjs/core';
import { AppModule } from './app.module';
import { BadRequestException, Logger } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import { createZodValidationPipe } from 'nestjs-zod';
import { ZodError } from 'zod';
import { HttpExceptionFilter } from './common/filters/http-exeption.filter';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor.filter';

const ZodValidationPipe = createZodValidationPipe({
  createValidationException: (error) => {
    const zodError = error as ZodError;
    return new BadRequestException({
      message: 'Validation failed',
      error: zodError.issues.map(
        (issue) => `${issue.path.join('.')}: ${issue.message}`,
      ),
    });
  },
});

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  const logger = new Logger('AuthModule API');

  app.enableShutdownHooks();

  app.enableCors({
    origin: process.env.TRUSTED_ORIGINS?.split(',') ?? [
      'http://localhost:5173',
      'http://localhost:5174',
    ],
    credentials: true,
    exposedHeaders: ['Content-Disposition', 'X-Export-Rows'],
  });

  app.use(cookieParser());
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Pragma', 'no-cache');
    }
    next();
  });
  app.useStaticAssets(join(process.cwd(), 'public'), { prefix: '/public' });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ZodValidationPipe());
  app.useGlobalFilters(
    new HttpExceptionFilter(),
    new PrismaExceptionFilter(app.get(HttpAdapterHost).httpAdapter),
  );
  app.useGlobalInterceptors(new ResponseInterceptor(app.get(Reflector)));

  logger.log('AuthModule API initialized');
  logger.log(`Listening on port ${process.env.PORT ?? 3000}`);
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
