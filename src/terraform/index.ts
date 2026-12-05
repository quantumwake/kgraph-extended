/**
 * terraform — `terraform graph` (legacy and modern DOT formats) and
 * `terraform show -json` plans → a typed dependency model.
 */
export type { TerraformItem, TerraformKind } from './address';
export { parseTerraformAddress, stripGraphDecorations, stripIndexKeys } from './address';
export type { TerraformEdge, TerraformGraph, TerraformGraphOptions, TerraformModule } from './graph';
export { parseTerraformGraph } from './graph';
export type { PlanAction } from './plan';
export { parsePlanActions } from './plan';
export { TERRAFORM_SAMPLE, TERRAFORM_SAMPLE_LEGACY } from './samples';
