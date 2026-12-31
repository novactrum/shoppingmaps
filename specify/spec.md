# Especificação do Projeto: `shoppingmaps`

- **Projeto:** `products/shoppingmaps` (Produto B2C — Navegação Indoor para Shoppings e Ambientes Fechados)
- **Status:** `Active`
- **Atualizado em:** `2026-12-31`
- **Spec Skill:** `novactrum-spec-workflow`

---

## 1. Problema a Resolver
GPS tradicional perde precisão em ambientes internos (shoppings, galerias, centros comerciais). Visitantes perdem tempo procurando lojas, banheiros, elevadores, saídas e rotas entre andares.

## 2. Goals (Objetivos)
- Entregar navegação indoor intuitiva — **"O Waze para Shoppings e Ambientes Fechados"**.
- Priorizar **100% Native iOS First** (Swift / SwiftUI, iOS 17+, Swift 6 strict concurrency), preparando evolução futura para Android nativo (Kotlin / Jetpack Compose).
- Persistir plantas, lojas e grafos de rota indoor localmente (**offline-first** com SwiftData) e sincronizar via camada backend compartilhada (PostgreSQL + Redis).

## 3. Non-Goals (Fora de Escopo)
- Depender de sinal GPS contínuo para navegação entre lojas e andares.
- Versionar segredos ou chaves de API no Git (repositório público!).
- Acoplar deploy ou banco ao core administrativo da Novactrum.

## 4. Personas & Jornadas Principais
- **Visitante no shopping:** busca loja/serviço, visualiza o andar correto e segue a rota indoor mais curta mesmo com sinal móvel fraco.
- **Administrador de dados / mapas:** mantém plantas, pontos de interesse (POIs) e conexões de grafos (escadas, elevadores, escadas rolantes).

## 5. Requisitos Funcionais & Não-Funcionais
- **RF-01 (Busca & Roteamento Indoor):** localizar lojas/serviços e traçar rotas entre pontos e andares.
- **RF-02 (Offline-First):** acesso a plantas, lojas e grafos armazenados em SwiftData sem exigir conexão ativa.
- **RF-03 (UI Nativa Moderna):** estado via `@Observable` + `@MainActor`, formatação com `FormatStyle` e gestos/animações fluidas em SwiftUI.
- **RNF-01 (Concorrência Segura):** conformidade com Swift 6 strict concurrency.

## 6. Edge Cases & Modos de Falha
- **Sinal fraco ou modo avião dentro do shopping:** garantir consulta e roteamento offline via SwiftData.
- **Transição entre andares sem acessibilidade:** suportar rotas preferindo elevador quando aplicável.
- **Dados desatualizados de lojas fechadas/mudadas:** sincronização incremental limpa com camada remota quando online.

## 7. Segurança, Privacidade (LGPD) & Restrições
- Zero segredos versionados no repositório público. O Compose exige `POSTGRES_PASSWORD` e `REDIS_PASSWORD` (`:?required`), sem senha default.
- Minimização de dados de localização do usuário conforme boas práticas de privacidade/LGPD.
- Transporte estritamente via HTTPS (`https://shoppingmaps-api.novactrum.com.br`), API em bind loopback `127.0.0.1:3600` e ATS estrito no app iOS.

## 8. Critérios de Sucesso Mensuráveis
- [ ] Compilação Xcode (`BuildProject`) limpa sem erros de Swift 6 concurrency.
- [ ] Busca e cálculo de rota indoor funcionando em modo offline.
- [ ] Zero credenciais ou tokens expostos no repositório público.

## 9. Roadmap & Status de Entrega
- [x] **Etapa 0:** Limpeza & Setup Inicial (XcodeGen, Swift 6 e strict concurrency).
- [x] **Etapa 1:** Arquitetura Limpa & SwiftData (repositórios desacoplados, DTOs e JSON externo).
- [x] **Etapa 2:** Motor de Mapa em 2 Estágios (`MAP` / `MALL-{andar}`, seletor de pisos, sync offline-first, tema dinâmico e rotas externas).
- [ ] **Etapa 3 (Roadmap Pendente):** Busca & Descoberta Rápida (`MallSearchBarView`, filtros por chips e Bottom Sheet de detalhes da loja).
- [ ] **Etapa 4 (Roadmap Pendente):** Motor de Roteamento Indoor Turn-by-Turn (grafo de corredores com A*, traçado animado e instruções passo a passo).
