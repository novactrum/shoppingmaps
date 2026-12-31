import Fastify, { type FastifyInstance } from "fastify";
import compress from "@fastify/compress";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import type { EnvConfig } from "./config/EnvConfig.js";
import { AppError, InternalError, NotFoundError } from "./domain/errors/AppError.js";
import type {
  ICacheService,
  IDatabaseClient,
  IMallRepository,
} from "./domain/interfaces/index.js";
import { RedisCacheService } from "./infrastructure/cache/RedisCacheService.js";
import { DatabaseInitializer } from "./infrastructure/database/DatabaseInitializer.js";
import { PostgresDatabase } from "./infrastructure/database/PostgresDatabase.js";
import { HealthController } from "./presentation/http/controllers/HealthController.js";
import { MallController } from "./presentation/http/controllers/MallController.js";
import { MallRepository } from "./repositories/MallRepository.js";
import { MallService } from "./services/MallService.js";

export interface AppBuilderDependencies {
  env: EnvConfig;
  database?: IDatabaseClient;
  cache?: ICacheService;
  mallRepo?: IMallRepository;
}

export interface BuiltApp {
  app: FastifyInstance;
  database: IDatabaseClient;
  cache: ICacheService;
  initializeDatabase: () => Promise<number>;
}

/**
 * Dependency-injected Fastify builder for ShoppingMaps API.
 */
export class FastifyAppBuilder {
  private readonly deps: AppBuilderDependencies;

  constructor(deps: AppBuilderDependencies) {
    this.deps = deps;
  }

  public async build(): Promise<BuiltApp> {
    const { env } = this.deps;
    const database =
      this.deps.database ?? new PostgresDatabase(env.values.DATABASE_URL);
    const cache =
      this.deps.cache ?? new RedisCacheService(env.values.REDIS_URL);

    /* Fastify 5 rejeita trustProxy numérico (fail-closed + erro de TS); usa CIDRs confiáveis de proxy local/Docker */
    const app = Fastify({
      logger: env.values.NODE_ENV !== "test",
      trustProxy: [
        "127.0.0.1",
        "::1",
        "10.0.0.0/8",
        "172.16.0.0/12",
        "192.168.0.0/16",
      ],
    });

    await app.register(compress, { global: true });
    await app.register(helmet, { contentSecurityPolicy: false });
    await app.register(cors, { origin: env.corsOrigin });
    await app.register(rateLimit, {
      max: 120,
      timeWindow: "1 minute",
    });

    if (env.values.ENABLE_SWAGGER) {
      await app.register(swagger, {
        openapi: {
          info: {
            title: "ShoppingMaps API",
            description:
              "API REST para mapas indoor, pisos e lojas do ShoppingMaps",
            version: "1.0.0",
          },
        },
      });
      await app.register(swaggerUi, {
        routePrefix: "/docs",
      });
    }

    app.setErrorHandler((error, request, reply) => {
      reply.header("Content-Type", "application/problem+json");
      if (error instanceof AppError) {
        return reply
          .status(error.statusCode)
          .send(error.toProblemDetails(request.url));
      }

      const fastifyError = error as { statusCode?: number; message?: string };
      if (fastifyError.statusCode === 429) {
        return reply.status(429).send({
          type: "https://api.shoppingmaps.app/errors/rate-limit",
          title: "Muitas requisições",
          status: 429,
          detail:
            fastifyError.message ||
            "Limite de requisições excedido. Aguarde antes de tentar novamente.",
          instance: request.url,
        });
      }

      request.log.error(error);
      const internal = new InternalError();
      return reply
        .status(internal.statusCode)
        .send(internal.toProblemDetails(request.url));
    });

    app.setNotFoundHandler((request, reply) => {
      reply.header("Content-Type", "application/problem+json");
      const notFound = new NotFoundError(
        `Rota ${request.method} ${request.url} não encontrada.`
      );
      return reply
        .status(notFound.statusCode)
        .send(notFound.toProblemDetails(request.url));
    });

    const mallRepo = this.deps.mallRepo ?? new MallRepository(database);
    const mallService = new MallService({
      repo: mallRepo,
      cache,
      ttlSeconds: env.values.CACHE_TTL_SECONDS,
    });

    const healthController = new HealthController(database, cache);
    const mallController = new MallController(mallService);

    app.get("/", async () => ({
      service: "shoppingmaps-api",
      name: "ShoppingMaps API",
      status: "ok",
      version: "1.0.0",
      endpoints: {
        health: "/health",
        malls: "/v1/malls",
        mallBySlug: "/v1/malls/:slug",
        mallVersion: "/v1/malls/:slug/version",
        mallStores: "/v1/malls/:slug/stores",
      },
    }));

    app.get("/health", healthController.check);

    app.get(
      "/v1/malls",
      {
        schema: {
          tags: ["Malls"],
          summary: "Lista shoppings disponíveis",
        },
      },
      mallController.listMalls
    );
    app.get(
      "/v1/malls/:slug",
      {
        schema: {
          tags: ["Malls"],
          summary: "Retorna configuração completa de um shopping",
          params: {
            type: "object",
            required: ["slug"],
            properties: {
              slug: { type: "string" },
            },
          },
        },
      },
      mallController.getMallBySlug
    );
    app.get(
      "/v1/malls/:slug/version",
      {
        schema: {
          tags: ["Malls"],
          summary: "Retorna versão do schema de um shopping",
          params: {
            type: "object",
            required: ["slug"],
            properties: {
              slug: { type: "string" },
            },
          },
        },
      },
      mallController.getMallVersion
    );
    app.get(
      "/v1/malls/:slug/stores",
      {
        schema: {
          tags: ["Malls"],
          summary: "Busca lojas dentro de um shopping",
          params: {
            type: "object",
            required: ["slug"],
            properties: {
              slug: { type: "string" },
            },
          },
          querystring: {
            type: "object",
            properties: {
              q: { type: "string" },
              category: { type: "string" },
              floor: { type: "string" },
            },
          },
        },
      },
      mallController.searchStores
    );

    const initializeDatabase = async (): Promise<number> => {
      const initializer = new DatabaseInitializer(
        database,
        env.values.CONFIGS_DIR
      );
      const count = await initializer.initialize();
      await cache.deleteByPrefix("shoppingmaps:");
      return count;
    };

    return {
      app,
      database,
      cache,
      initializeDatabase,
    };
  }
}
