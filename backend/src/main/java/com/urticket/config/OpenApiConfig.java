package com.urticket.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;

/**
 * Swagger UI: http://localhost:8081/swagger-ui.html
 * Log in with POST /api/auth/login, copy the token, click "Authorize" and paste it.
 */
@Configuration
public class OpenApiConfig {

    @Bean
    OpenAPI urTicketOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("UrTicket API")
                        .version("0.2.0")
                        .description("""
                                Movie ticket booking API. Prices are in Myanmar Kyat (KS).

                                **To try protected endpoints:** call `POST /api/auth/login`
                                (admin: `admin@urticket.local` / `Admin@12345`), copy `token`,
                                click **Authorize** and paste it."""))
                .components(new Components().addSecuritySchemes("bearer",
                        new SecurityScheme().type(SecurityScheme.Type.HTTP).scheme("bearer").bearerFormat("JWT")))
                .addSecurityItem(new SecurityRequirement().addList("bearer"));
    }
}
