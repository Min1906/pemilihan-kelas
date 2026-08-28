import 'reflect-metadata';
import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  const configuredOrigin = config.get('FRONTEND_URL');

  const cors: CorsOptions = {
    origin: (origin, callback) => {
      if (
        !origin ||
        origin === configuredOrigin ||
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ||
        /\.vercel\.app$/.test(origin)
      ) {
        return callback(null, true);
      }
      return callback(new Error('Origin tidak diizinkan oleh CORS'), false);
    },
    credentials: true,
  };

  app.use(helmet());
  app.setGlobalPrefix('api/v1');
  app.enableCors(cors);
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  const swagger = new DocumentBuilder()
    .setTitle('EduPath XI API')
    .setVersion('2.4.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swagger));

  const port = Number(process.env.PORT || config.get('PORT') || 4000);
  await app.listen(port);
  console.log(`EduPath XI Backend berjalan pada port ${port}`);
}
bootstrap();
