import api, { route } from "@forge/api";
import { z } from "zod";
import type { EvidenceItem } from "../../domain/evidence-item";
import type {
  AssessmentContext,
  TargetAssessmentContext,
} from "../../context-guard/types/assessment-context";
import type { AdrReference } from "../../context-guard/types/adr-reference";
import type { ProposedRequirement } from "../../context-guard/types/proposed-requirement";
import { validateAssessmentContext } from "../../context-guard/validation";
import type {
  ConfluenceRepository,
  ConfluenceRepositoryInput,
} from "../confluence-repository";
import { isAdrRequirementConflict } from "../adr-requirement-comparison";

const NON_EMPTY_STRING = z.string().refine((value) => value.trim().length > 0);

const ADR_METADATA_SCHEMA = z
  .object({
    schemaVersion: z.literal(1),
    adrId: NON_EMPTY_STRING,
    decisionState: z.enum([
      "accepted",
      "draft",
      "rejected",
      "archived",
      "superseded",
    ]),
    isCurrent: z.boolean(),
    applicableServices: z.array(
      z
        .object({
          id: NON_EMPTY_STRING,
          kind: z.enum(["service", "system"]),
        })
        .strict(),
    ),
    requirements: z.array(
      z
        .object({
          key: NON_EMPTY_STRING,
          operator: z.literal("equals"),
          valueType: z.literal("enum-id"),
          requiredValue: NON_EMPTY_STRING,
        })
        .strict(),
    ),
  })
  .strict()
  .superRefine((metadata, context) => {
    const requirementKeys = metadata.requirements.map(
      (requirement) => requirement.key,
    );
    if (new Set(requirementKeys).size !== requirementKeys.length) {
      context.addIssue({
        code: "custom",
        path: ["requirements"],
        message: "ADR requirement keys must be unique.",
      });
    }
  });

type AdrMetadata = z.infer<typeof ADR_METADATA_SCHEMA>;

interface ContentPage {
  id: string;
  title: string;
  status: string;
  version: number;
}

interface ResolvedAdrPage {
  page: ContentPage;
  metadata: AdrMetadata;
}

export type ConfluenceApiRequest =
  | {
      kind: "content";
      contentId: string;
    }
  | {
      kind: "content-property";
      contentId: string;
      propertyKey: string;
    }
  | {
      kind: "content-search";
      cql: string;
      start: number;
      limit: number;
    };

export interface ConfluenceApiResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

export type ConfluenceApiRequester = (
  request: ConfluenceApiRequest,
) => Promise<ConfluenceApiResponse>;

export interface ConfluenceApiRepositoryConfiguration {
  adrSpaceKey: string;
  metadataPropertyKey: string;
}

export class ConfluenceApiRepositoryConfigurationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "ConfluenceApiRepositoryConfigurationError";
  }
}

export class ConfluenceApiRepositoryError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "ConfluenceApiRepositoryError";
  }
}

const SEARCH_PAGE_LIMIT = 100;
const MAX_SEARCH_PAGES = 20;

const requestConfluenceAsUser: ConfluenceApiRequester = (request) => {
  const confluence = api.asUser();

  switch (request.kind) {
    case "content":
      return confluence.requestConfluence(
        route`/wiki/rest/api/content/${request.contentId}?expand=version,space`,
      );
    case "content-property":
      return confluence.requestConfluence(
        route`/wiki/rest/api/content/${request.contentId}/property/${request.propertyKey}`,
      );
    case "content-search":
      return confluence.requestConfluence(
        route`/wiki/rest/api/content/search?cql=${request.cql}&start=${request.start}&limit=${request.limit}`,
      );
  }
};

export class ConfluenceApiRepository implements ConfluenceRepository {
  public constructor(
    private readonly configuration: ConfluenceApiRepositoryConfiguration,
    private readonly requester: ConfluenceApiRequester =
      requestConfluenceAsUser,
  ) {
    this.validateConfiguration(configuration);
  }

  public findArchitectureConflictEvidence(
    context: AssessmentContext,
  ): Promise<EvidenceItem[]>;
  public findArchitectureConflictEvidence(
    issueKey: string,
  ): Promise<EvidenceItem[]>;
  public findArchitectureConflictEvidence(
    input: ConfluenceRepositoryInput,
  ): Promise<EvidenceItem[]>;
  public async findArchitectureConflictEvidence(
    input: ConfluenceRepositoryInput,
  ): Promise<EvidenceItem[]> {
    const context = this.requireTargetContext(input);
    this.assertCollectionsDidNotFail(context);

    if (
      context.adrReferences.status.status !== "complete" ||
      context.adrReferences.values.length === 0
    ) {
      return [];
    }

    const activeReferences = context.adrReferences.values.filter(
      (reference) => reference.relationshipState !== "historical",
    );
    if (activeReferences.length === 0) {
      return [];
    }

    if (
      context.applicableServices.status.status !== "complete" ||
      context.applicableServices.values.length === 0
    ) {
      throw new ConfluenceApiRepositoryError(
        "Applicable services are required to evaluate linked ADR references.",
      );
    }

    const pagesByContentId = new Map<string, ResolvedAdrPage>();
    const contentIdByAdrId = new Map<string, string>();

    for (const reference of activeReferences) {
      const page = await this.resolveReference(reference);
      if (!page || !this.isActiveAdr(page.metadata)) {
        continue;
      }

      const previousContentId = contentIdByAdrId.get(page.metadata.adrId);
      if (previousContentId && previousContentId !== page.page.id) {
        throw new ConfluenceApiRepositoryError(
          `Multiple current accepted Confluence pages resolve to ADR ${page.metadata.adrId}.`,
        );
      }
      contentIdByAdrId.set(page.metadata.adrId, page.page.id);
      pagesByContentId.set(page.page.id, page);
    }

    const evidence: EvidenceItem[] = [];
    for (const page of pagesByContentId.values()) {
      if (!this.appliesToContext(page.metadata, context)) {
        continue;
      }

      for (const requirement of page.metadata.requirements) {
        const proposedRequirement = context.proposedRequirements.values.find(
          (item) => item.key === requirement.key,
        );
        if (!proposedRequirement) {
          throw new ConfluenceApiRepositoryError(
            `Proposed requirement ${requirement.key} is missing for linked applicable ADR ${page.metadata.adrId}.`,
          );
        }
        this.assertSupportedRequirementType(
          requirement.valueType,
          proposedRequirement,
        );

        if (
          !isAdrRequirementConflict(
            requirement.requiredValue,
            proposedRequirement.normalizedValue,
          )
        ) {
          continue;
        }

        evidence.push({
          id:
            `adr-conflict:${context.issueKey}:` +
            `${page.page.id}:${requirement.key}`,
          type: "ADR_CONFLICT",
          title: "ADR Conflict",
          source: "CONFLUENCE",
          sourceId: page.page.id,
          description:
            `${page.metadata.adrId} "${page.page.title}" ` +
            `(page ${page.page.id}, version ${page.page.version}) ` +
            `requires ${requirement.key}=${requirement.requiredValue}. ` +
            `${context.issueKey} proposes ${requirement.key}=` +
            `${proposedRequirement.normalizedValue}.`,
          blocking: true,
        });
      }
    }

    return evidence;
  }

  private validateConfiguration(
    configuration: ConfluenceApiRepositoryConfiguration,
  ): void {
    if (!/^[A-Za-z0-9_-]+$/.test(configuration.adrSpaceKey)) {
      throw new ConfluenceApiRepositoryConfigurationError(
        "Confluence ADR space key must contain only letters, numbers, underscores, and hyphens.",
      );
    }
    if (!/^[A-Za-z0-9._-]+$/.test(configuration.metadataPropertyKey)) {
      throw new ConfluenceApiRepositoryConfigurationError(
        "Confluence ADR metadata property key contains unsupported characters.",
      );
    }
  }

  private requireTargetContext(
    input: ConfluenceRepositoryInput,
  ): TargetAssessmentContext {
    if (typeof input === "string") {
      throw new ConfluenceApiRepositoryError(
        "A complete AssessmentContext is required for live ADR evaluation.",
      );
    }

    const context = validateAssessmentContext(input);
    if (!("kind" in context)) {
      throw new ConfluenceApiRepositoryError(
        "A target AssessmentContext is required for live ADR evaluation.",
      );
    }
    return context;
  }

  private assertCollectionsDidNotFail(
    context: TargetAssessmentContext,
  ): void {
    const collections = [
      [
        "ADR references",
        context.adrReferences.status,
        context.adrReferences.values.length,
      ],
      [
        "applicable services",
        context.applicableServices.status,
        context.applicableServices.values.length,
      ],
      [
        "proposed requirements",
        context.proposedRequirements.status,
        context.proposedRequirements.values.length,
      ],
    ] as const;

    for (const [label, status, valueCount] of collections) {
      if (status.status === "failed") {
        throw new ConfluenceApiRepositoryError(
          `${label} collection failed: ${status.failureDescription ?? status.failureKind}.`,
        );
      }
      if (status.status === "not-applicable" && valueCount > 0) {
        throw new ConfluenceApiRepositoryError(
          `${label} collection is marked not applicable but contains values.`,
        );
      }
    }
  }

  private async resolveReference(
    reference: AdrReference,
  ): Promise<ResolvedAdrPage | undefined> {
    switch (reference.type) {
      case "content-id":
        if (!/^\d+$/.test(reference.value)) {
          throw new ConfluenceApiRepositoryError(
            `Confluence content ID reference ${reference.value} is malformed.`,
          );
        }
        return this.fetchPage(reference.value, false);
      case "canonical-url":
        return this.fetchPage(this.contentIdFromUrl(reference.value), false);
      case "adr-id":
        return this.resolveAdrId(reference.value);
    }
  }

  private async resolveAdrId(
    adrId: string,
  ): Promise<ResolvedAdrPage | undefined> {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(adrId)) {
      throw new ConfluenceApiRepositoryError(
        `ADR identifier ${adrId} is malformed.`,
      );
    }

    const contentIds = await this.searchContentIds(adrId);
    const matchingPages: ResolvedAdrPage[] = [];
    for (const contentId of contentIds) {
      const page = await this.fetchPage(contentId, true);
      if (page?.metadata.adrId === adrId) {
        matchingPages.push(page);
      }
    }

    if (matchingPages.length === 0) {
      throw new ConfluenceApiRepositoryError(
        `ADR reference ${adrId} did not resolve to a page with matching metadata.`,
      );
    }

    const activePages = matchingPages.filter((page) =>
      this.isActiveAdr(page.metadata),
    );
    if (activePages.length > 1) {
      throw new ConfluenceApiRepositoryError(
        `Multiple current accepted Confluence pages resolve to ADR ${adrId}.`,
      );
    }

    return activePages[0];
  }

  private async searchContentIds(adrId: string): Promise<string[]> {
    const cql =
      `type = page AND space = "${this.configuration.adrSpaceKey}" ` +
      `AND title ~ "${adrId}"`;
    const contentIds: string[] = [];
    const seenContentIds = new Set<string>();
    let start = 0;

    for (let pageNumber = 0; pageNumber < MAX_SEARCH_PAGES; pageNumber += 1) {
      const response = await this.requester({
        kind: "content-search",
        cql,
        start,
        limit: SEARCH_PAGE_LIMIT,
      });
      const result = await this.readResponse(
        response,
        `Confluence ADR search for ${adrId}`,
      );
      const searchResult = this.asRecord(
        result,
        "Confluence content search response",
      );
      if (!Array.isArray(searchResult.results)) {
        throw new ConfluenceApiRepositoryError(
          "Confluence content search response is missing its results array.",
        );
      }
      if (searchResult.results.length > SEARCH_PAGE_LIMIT) {
        throw new ConfluenceApiRepositoryError(
          "Confluence content search returned more results than requested.",
        );
      }

      for (const rawPage of searchResult.results) {
        const page = this.asRecord(rawPage, "Confluence search result");
        const contentId = this.contentIdFromValue(page.id);
        if (seenContentIds.has(contentId)) {
          throw new ConfluenceApiRepositoryError(
            `Confluence ADR search returned duplicate content ID ${contentId}.`,
          );
        }
        seenContentIds.add(contentId);
        contentIds.push(contentId);
      }

      const nextStart = this.getNextSearchStart(
        searchResult,
        start,
        searchResult.results.length,
      );
      if (nextStart === undefined) {
        return contentIds;
      }
      if (
        searchResult.results.length === 0 ||
        nextStart < start + searchResult.results.length
      ) {
        throw new ConfluenceApiRepositoryError(
          "Confluence content search pagination did not advance.",
        );
      }
      start = nextStart;
    }

    throw new ConfluenceApiRepositoryError(
      `Confluence ADR search for ${adrId} exceeded the supported pagination limit.`,
    );
  }

  private getNextSearchStart(
    searchResult: Record<string, unknown>,
    currentStart: number,
    resultCount: number,
  ): number | undefined {
    const rawLinks = searchResult._links;
    if (rawLinks !== undefined) {
      const links = this.asRecord(rawLinks, "Confluence search links");
      if (
        links.next !== undefined &&
        links.next !== null &&
        links.next !== ""
      ) {
        if (typeof links.next !== "string") {
          throw new ConfluenceApiRepositoryError(
            "Confluence content search next link is malformed.",
          );
        }
        let nextUrl: URL;
        try {
          nextUrl = new URL(
            links.next,
            "https://confluence.invalid",
          );
        } catch {
          throw new ConfluenceApiRepositoryError(
            "Confluence content search next link is malformed.",
          );
        }
        const nextStart = Number(nextUrl.searchParams.get("start"));
        if (!Number.isInteger(nextStart) || nextStart <= currentStart) {
          throw new ConfluenceApiRepositoryError(
            "Confluence content search next link has an invalid start offset.",
          );
        }
        return nextStart;
      }
    }

    if (resultCount === SEARCH_PAGE_LIMIT) {
      return currentStart + SEARCH_PAGE_LIMIT;
    }

    const totalSize = searchResult.totalSize;
    if (
      typeof totalSize === "number" &&
      Number.isInteger(totalSize) &&
      currentStart + resultCount < totalSize
    ) {
      if (resultCount === 0) {
        throw new ConfluenceApiRepositoryError(
          "Confluence content search pagination stopped before all results were read.",
        );
      }
      return currentStart + resultCount;
    }

    return undefined;
  }

  private async fetchPage(
    contentId: string,
    allowMissingMetadata: boolean,
  ): Promise<ResolvedAdrPage | undefined> {
    const pageResponse = await this.requester({
      kind: "content",
      contentId,
    });
    const rawPage = await this.readResponse(
      pageResponse,
      `Confluence page ${contentId} read`,
    );
    const page = this.parseContentPage(rawPage, contentId);
    if (page.status !== "current") {
      return undefined;
    }

    const propertyResponse = await this.requester({
      kind: "content-property",
      contentId,
      propertyKey: this.configuration.metadataPropertyKey,
    });
    if (!propertyResponse.ok && allowMissingMetadata && propertyResponse.status === 404) {
      return undefined;
    }
    const rawProperty = await this.readResponse(
      propertyResponse,
      `Confluence ADR metadata property ${this.configuration.metadataPropertyKey} for page ${contentId}`,
    );
    const property = this.asRecord(
      rawProperty,
      "Confluence ADR content property",
    );
    if (
      property.key !== this.configuration.metadataPropertyKey ||
      !Object.prototype.hasOwnProperty.call(property, "value")
    ) {
      throw new ConfluenceApiRepositoryError(
        `Confluence page ${contentId} returned an invalid ADR metadata property.`,
      );
    }

    const parsedMetadata = ADR_METADATA_SCHEMA.safeParse(property.value);
    if (!parsedMetadata.success) {
      throw new ConfluenceApiRepositoryError(
        `Confluence ADR metadata on page ${contentId} is malformed.`,
      );
    }

    return { page, metadata: parsedMetadata.data };
  }

  private parseContentPage(
    value: unknown,
    requestedContentId: string,
  ): ContentPage {
    const page = this.asRecord(value, "Confluence content response");
    const id = this.contentIdFromValue(page.id);
    if (id !== requestedContentId || page.type !== "page") {
      throw new ConfluenceApiRepositoryError(
        `Confluence content response does not match requested page ${requestedContentId}.`,
      );
    }
    if (typeof page.status !== "string" || page.status.trim().length === 0) {
      throw new ConfluenceApiRepositoryError(
        `Confluence page ${requestedContentId} is missing its status.`,
      );
    }
    if (typeof page.title !== "string" || page.title.trim().length === 0) {
      throw new ConfluenceApiRepositoryError(
        `Confluence page ${requestedContentId} is missing its title.`,
      );
    }

    const space = this.asRecord(page.space, "Confluence page space");
    if (
      typeof space.key !== "string" ||
      space.key !== this.configuration.adrSpaceKey
    ) {
      throw new ConfluenceApiRepositoryError(
        `Confluence page ${requestedContentId} is outside the configured ADR space.`,
      );
    }

    const version = this.asRecord(page.version, "Confluence page version");
    if (
      typeof version.number !== "number" ||
      !Number.isInteger(version.number) ||
      version.number < 1
    ) {
      throw new ConfluenceApiRepositoryError(
        `Confluence page ${requestedContentId} has an invalid version.`,
      );
    }

    return {
      id,
      title: page.title,
      status: page.status,
      version: version.number,
    };
  }

  private contentIdFromUrl(value: string): string {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new ConfluenceApiRepositoryError(
        `Confluence ADR URL ${value} is malformed.`,
      );
    }

    if (url.protocol !== "https:") {
      throw new ConfluenceApiRepositoryError(
        "Confluence ADR URLs must use HTTPS.",
      );
    }

    const pagePathMatch = url.pathname.match(
      /\/wiki\/spaces\/[^/]+\/pages\/(\d+)(?:\/|$)/,
    );
    const pageId =
      pagePathMatch?.[1] ??
      (url.pathname.endsWith("/wiki/pages/viewpage.action")
        ? url.searchParams.get("pageId")
        : null);
    if (!pageId || !/^\d+$/.test(pageId)) {
      throw new ConfluenceApiRepositoryError(
        `Confluence ADR URL ${value} does not contain a supported page ID.`,
      );
    }

    return pageId;
  }

  private contentIdFromValue(value: unknown): string {
    const contentId =
      typeof value === "number" && Number.isInteger(value)
        ? String(value)
        : typeof value === "string"
          ? value
          : undefined;
    if (!contentId || !/^\d+$/.test(contentId)) {
      throw new ConfluenceApiRepositoryError(
        "Confluence content response contains a malformed content ID.",
      );
    }
    return contentId;
  }

  private isActiveAdr(metadata: AdrMetadata): boolean {
    return metadata.decisionState === "accepted" && metadata.isCurrent;
  }

  private appliesToContext(
    metadata: AdrMetadata,
    context: TargetAssessmentContext,
  ): boolean {
    if (metadata.applicableServices.length === 0) {
      throw new ConfluenceApiRepositoryError(
        `Accepted ADR ${metadata.adrId} does not declare applicable services.`,
      );
    }

    return context.applicableServices.values.some((service) =>
      metadata.applicableServices.some(
        (applicableService) =>
          applicableService.id === service.id &&
          applicableService.kind === service.kind,
      ),
    );
  }

  private assertSupportedRequirementType(
    adrValueType: "enum-id",
    proposedRequirement: ProposedRequirement,
  ): void {
    if (proposedRequirement.valueType !== adrValueType) {
      throw new ConfluenceApiRepositoryError(
        `ADR requirement ${proposedRequirement.key} uses ${adrValueType}, but the proposed value uses ${proposedRequirement.valueType}.`,
      );
    }
  }

  private async readResponse(
    response: ConfluenceApiResponse,
    operation: string,
  ): Promise<unknown> {
    if (!response.ok) {
      throw new ConfluenceApiRepositoryError(
        `${operation} failed with status ${response.status}.`,
      );
    }
    return response.json();
  }

  private asRecord(
    value: unknown,
    description: string,
  ): Record<string, unknown> {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new ConfluenceApiRepositoryError(`${description} is malformed.`);
    }
    return value as Record<string, unknown>;
  }
}
