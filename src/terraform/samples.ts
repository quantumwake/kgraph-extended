/**
 * samples — `terraform graph` output for a realistic AWS stack, in both
 * formats, for demos and tests.
 *
 * The stack: root variables (region, env, vpc_cidr), locals (name_prefix,
 * tags), the availability-zones and EKS-auth data sources, outputs, and the
 * aws / random / kubernetes / helm providers; module `network` (VPC, public
 * and private subnets with `count`, internet gateway, EIP + NAT gateway, route
 * tables, routes, associations) with the nested module `endpoints` (S3 and
 * ECR VPC endpoints); module `database` (random_password, Secrets Manager
 * secret + version, DB subnet group, security group, RDS instance); module
 * `cluster` (IAM roles + policy attachments, EKS cluster and node group,
 * a Kubernetes namespace and secret, two Helm releases).
 */

/**
 * Legacy format (Terraform ≤ 1.6, and `terraform graph -type=plan`):
 * `[root]`-prefixed `(expand)` nodes, providers, variables, locals, outputs,
 * module expand / close nodes and meta nodes, transitively reduced.
 */
export const TERRAFORM_SAMPLE_LEGACY = String.raw`digraph {
	compound = "true"
	newrank = "true"
	subgraph "root" {
		"[root] data.aws_availability_zones.available (expand)" [label = "data.aws_availability_zones.available", shape = "box"]
		"[root] data.aws_eks_cluster_auth.this (expand)" [label = "data.aws_eks_cluster_auth.this", shape = "box"]
		"[root] local.name_prefix (expand)" [label = "local.name_prefix", shape = "note"]
		"[root] local.tags (expand)" [label = "local.tags", shape = "note"]
		"[root] module.cluster.aws_eks_cluster.this (expand)" [label = "module.cluster.aws_eks_cluster.this", shape = "box"]
		"[root] module.cluster.aws_eks_node_group.default (expand)" [label = "module.cluster.aws_eks_node_group.default", shape = "box"]
		"[root] module.cluster.aws_iam_role.cluster (expand)" [label = "module.cluster.aws_iam_role.cluster", shape = "box"]
		"[root] module.cluster.aws_iam_role.node (expand)" [label = "module.cluster.aws_iam_role.node", shape = "box"]
		"[root] module.cluster.aws_iam_role_policy_attachment.cluster_policy (expand)" [label = "module.cluster.aws_iam_role_policy_attachment.cluster_policy", shape = "box"]
		"[root] module.cluster.aws_iam_role_policy_attachment.node_cni (expand)" [label = "module.cluster.aws_iam_role_policy_attachment.node_cni", shape = "box"]
		"[root] module.cluster.aws_iam_role_policy_attachment.node_ecr (expand)" [label = "module.cluster.aws_iam_role_policy_attachment.node_ecr", shape = "box"]
		"[root] module.cluster.aws_iam_role_policy_attachment.node_worker (expand)" [label = "module.cluster.aws_iam_role_policy_attachment.node_worker", shape = "box"]
		"[root] module.cluster.helm_release.cert_manager (expand)" [label = "module.cluster.helm_release.cert_manager", shape = "box"]
		"[root] module.cluster.helm_release.ingress_nginx (expand)" [label = "module.cluster.helm_release.ingress_nginx", shape = "box"]
		"[root] module.cluster.kubernetes_namespace.apps (expand)" [label = "module.cluster.kubernetes_namespace.apps", shape = "box"]
		"[root] module.cluster.kubernetes_secret.db (expand)" [label = "module.cluster.kubernetes_secret.db", shape = "box"]
		"[root] module.cluster.output.cluster_ca_data (expand)" [label = "module.cluster.output.cluster_ca_data", shape = "note"]
		"[root] module.cluster.output.cluster_endpoint (expand)" [label = "module.cluster.output.cluster_endpoint", shape = "note"]
		"[root] module.cluster.output.cluster_name (expand)" [label = "module.cluster.output.cluster_name", shape = "note"]
		"[root] module.cluster.var.db_secret_arn (expand)" [label = "module.cluster.var.db_secret_arn", shape = "note"]
		"[root] module.cluster.var.name (expand)" [label = "module.cluster.var.name", shape = "note"]
		"[root] module.cluster.var.subnet_ids (expand)" [label = "module.cluster.var.subnet_ids", shape = "note"]
		"[root] module.cluster.var.tags (expand)" [label = "module.cluster.var.tags", shape = "note"]
		"[root] module.cluster.var.vpc_id (expand)" [label = "module.cluster.var.vpc_id", shape = "note"]
		"[root] module.database.aws_db_instance.this (expand)" [label = "module.database.aws_db_instance.this", shape = "box"]
		"[root] module.database.aws_db_subnet_group.this (expand)" [label = "module.database.aws_db_subnet_group.this", shape = "box"]
		"[root] module.database.aws_secretsmanager_secret.db (expand)" [label = "module.database.aws_secretsmanager_secret.db", shape = "box"]
		"[root] module.database.aws_secretsmanager_secret_version.db (expand)" [label = "module.database.aws_secretsmanager_secret_version.db", shape = "box"]
		"[root] module.database.aws_security_group.db (expand)" [label = "module.database.aws_security_group.db", shape = "box"]
		"[root] module.database.output.endpoint (expand)" [label = "module.database.output.endpoint", shape = "note"]
		"[root] module.database.output.secret_arn (expand)" [label = "module.database.output.secret_arn", shape = "note"]
		"[root] module.database.random_password.master (expand)" [label = "module.database.random_password.master", shape = "box"]
		"[root] module.database.var.name (expand)" [label = "module.database.var.name", shape = "note"]
		"[root] module.database.var.subnet_ids (expand)" [label = "module.database.var.subnet_ids", shape = "note"]
		"[root] module.database.var.tags (expand)" [label = "module.database.var.tags", shape = "note"]
		"[root] module.database.var.vpc_id (expand)" [label = "module.database.var.vpc_id", shape = "note"]
		"[root] module.network.aws_eip.nat (expand)" [label = "module.network.aws_eip.nat", shape = "box"]
		"[root] module.network.aws_internet_gateway.this (expand)" [label = "module.network.aws_internet_gateway.this", shape = "box"]
		"[root] module.network.aws_nat_gateway.this (expand)" [label = "module.network.aws_nat_gateway.this", shape = "box"]
		"[root] module.network.aws_route.private_nat (expand)" [label = "module.network.aws_route.private_nat", shape = "box"]
		"[root] module.network.aws_route.public_internet (expand)" [label = "module.network.aws_route.public_internet", shape = "box"]
		"[root] module.network.aws_route_table.private (expand)" [label = "module.network.aws_route_table.private", shape = "box"]
		"[root] module.network.aws_route_table.public (expand)" [label = "module.network.aws_route_table.public", shape = "box"]
		"[root] module.network.aws_route_table_association.private (expand)" [label = "module.network.aws_route_table_association.private", shape = "box"]
		"[root] module.network.aws_route_table_association.public (expand)" [label = "module.network.aws_route_table_association.public", shape = "box"]
		"[root] module.network.aws_subnet.private (expand)" [label = "module.network.aws_subnet.private", shape = "box"]
		"[root] module.network.aws_subnet.public (expand)" [label = "module.network.aws_subnet.public", shape = "box"]
		"[root] module.network.aws_vpc.this (expand)" [label = "module.network.aws_vpc.this", shape = "box"]
		"[root] module.network.module.endpoints.aws_security_group.endpoints (expand)" [label = "module.network.module.endpoints.aws_security_group.endpoints", shape = "box"]
		"[root] module.network.module.endpoints.aws_vpc_endpoint.ecr_api (expand)" [label = "module.network.module.endpoints.aws_vpc_endpoint.ecr_api", shape = "box"]
		"[root] module.network.module.endpoints.aws_vpc_endpoint.s3 (expand)" [label = "module.network.module.endpoints.aws_vpc_endpoint.s3", shape = "box"]
		"[root] module.network.module.endpoints.output.s3_endpoint_id (expand)" [label = "module.network.module.endpoints.output.s3_endpoint_id", shape = "note"]
		"[root] module.network.module.endpoints.var.route_table_ids (expand)" [label = "module.network.module.endpoints.var.route_table_ids", shape = "note"]
		"[root] module.network.module.endpoints.var.subnet_ids (expand)" [label = "module.network.module.endpoints.var.subnet_ids", shape = "note"]
		"[root] module.network.module.endpoints.var.vpc_id (expand)" [label = "module.network.module.endpoints.var.vpc_id", shape = "note"]
		"[root] module.network.output.private_subnet_ids (expand)" [label = "module.network.output.private_subnet_ids", shape = "note"]
		"[root] module.network.output.public_subnet_ids (expand)" [label = "module.network.output.public_subnet_ids", shape = "note"]
		"[root] module.network.output.vpc_id (expand)" [label = "module.network.output.vpc_id", shape = "note"]
		"[root] module.network.var.azs (expand)" [label = "module.network.var.azs", shape = "note"]
		"[root] module.network.var.cidr (expand)" [label = "module.network.var.cidr", shape = "note"]
		"[root] module.network.var.name (expand)" [label = "module.network.var.name", shape = "note"]
		"[root] module.network.var.tags (expand)" [label = "module.network.var.tags", shape = "note"]
		"[root] output.cluster_endpoint (expand)" [label = "output.cluster_endpoint", shape = "note"]
		"[root] output.db_endpoint (expand)" [label = "output.db_endpoint", shape = "note"]
		"[root] output.vpc_id (expand)" [label = "output.vpc_id", shape = "note"]
		"[root] provider[\"registry.terraform.io/hashicorp/aws\"]" [label = "provider[\"registry.terraform.io/hashicorp/aws\"]", shape = "diamond"]
		"[root] provider[\"registry.terraform.io/hashicorp/helm\"]" [label = "provider[\"registry.terraform.io/hashicorp/helm\"]", shape = "diamond"]
		"[root] provider[\"registry.terraform.io/hashicorp/kubernetes\"]" [label = "provider[\"registry.terraform.io/hashicorp/kubernetes\"]", shape = "diamond"]
		"[root] provider[\"registry.terraform.io/hashicorp/random\"]" [label = "provider[\"registry.terraform.io/hashicorp/random\"]", shape = "diamond"]
		"[root] var.env" [label = "var.env", shape = "note"]
		"[root] var.region" [label = "var.region", shape = "note"]
		"[root] var.vpc_cidr" [label = "var.vpc_cidr", shape = "note"]
		"[root] data.aws_availability_zones.available (expand)" -> "[root] provider[\"registry.terraform.io/hashicorp/aws\"]"
		"[root] data.aws_eks_cluster_auth.this (expand)" -> "[root] module.cluster.output.cluster_name (expand)"
		"[root] local.name_prefix (expand)" -> "[root] var.env"
		"[root] local.tags (expand)" -> "[root] local.name_prefix (expand)"
		"[root] meta.count-boundary (EachMode fixup)" -> "[root] module.cluster.output.cluster_ca_data (expand)"
		"[root] meta.count-boundary (EachMode fixup)" -> "[root] module.cluster.output.cluster_name (expand)"
		"[root] meta.count-boundary (EachMode fixup)" -> "[root] module.database.output.secret_arn (expand)"
		"[root] meta.count-boundary (EachMode fixup)" -> "[root] module.network.module.endpoints.output.s3_endpoint_id (expand)"
		"[root] meta.count-boundary (EachMode fixup)" -> "[root] module.network.output.public_subnet_ids (expand)"
		"[root] meta.count-boundary (EachMode fixup)" -> "[root] output.cluster_endpoint (expand)"
		"[root] meta.count-boundary (EachMode fixup)" -> "[root] output.db_endpoint (expand)"
		"[root] meta.count-boundary (EachMode fixup)" -> "[root] output.vpc_id (expand)"
		"[root] module.cluster (close)" -> "[root] module.cluster.helm_release.cert_manager (expand)"
		"[root] module.cluster (close)" -> "[root] module.cluster.helm_release.ingress_nginx (expand)"
		"[root] module.cluster (close)" -> "[root] module.cluster.kubernetes_secret.db (expand)"
		"[root] module.cluster (close)" -> "[root] module.cluster.var.vpc_id (expand)"
		"[root] module.cluster.aws_eks_cluster.this (expand)" -> "[root] module.cluster.aws_iam_role_policy_attachment.cluster_policy (expand)"
		"[root] module.cluster.aws_eks_cluster.this (expand)" -> "[root] module.cluster.var.subnet_ids (expand)"
		"[root] module.cluster.aws_eks_cluster.this (expand)" -> "[root] module.cluster.var.tags (expand)"
		"[root] module.cluster.aws_eks_node_group.default (expand)" -> "[root] module.cluster.aws_eks_cluster.this (expand)"
		"[root] module.cluster.aws_eks_node_group.default (expand)" -> "[root] module.cluster.aws_iam_role_policy_attachment.node_cni (expand)"
		"[root] module.cluster.aws_eks_node_group.default (expand)" -> "[root] module.cluster.aws_iam_role_policy_attachment.node_ecr (expand)"
		"[root] module.cluster.aws_eks_node_group.default (expand)" -> "[root] module.cluster.aws_iam_role_policy_attachment.node_worker (expand)"
		"[root] module.cluster.aws_iam_role.cluster (expand)" -> "[root] module.cluster.var.name (expand)"
		"[root] module.cluster.aws_iam_role.cluster (expand)" -> "[root] provider[\"registry.terraform.io/hashicorp/aws\"]"
		"[root] module.cluster.aws_iam_role.node (expand)" -> "[root] module.cluster.var.name (expand)"
		"[root] module.cluster.aws_iam_role.node (expand)" -> "[root] provider[\"registry.terraform.io/hashicorp/aws\"]"
		"[root] module.cluster.aws_iam_role_policy_attachment.cluster_policy (expand)" -> "[root] module.cluster.aws_iam_role.cluster (expand)"
		"[root] module.cluster.aws_iam_role_policy_attachment.node_cni (expand)" -> "[root] module.cluster.aws_iam_role.node (expand)"
		"[root] module.cluster.aws_iam_role_policy_attachment.node_ecr (expand)" -> "[root] module.cluster.aws_iam_role.node (expand)"
		"[root] module.cluster.aws_iam_role_policy_attachment.node_worker (expand)" -> "[root] module.cluster.aws_iam_role.node (expand)"
		"[root] module.cluster.helm_release.cert_manager (expand)" -> "[root] module.cluster.aws_eks_node_group.default (expand)"
		"[root] module.cluster.helm_release.cert_manager (expand)" -> "[root] provider[\"registry.terraform.io/hashicorp/helm\"]"
		"[root] module.cluster.helm_release.ingress_nginx (expand)" -> "[root] module.cluster.kubernetes_namespace.apps (expand)"
		"[root] module.cluster.helm_release.ingress_nginx (expand)" -> "[root] provider[\"registry.terraform.io/hashicorp/helm\"]"
		"[root] module.cluster.kubernetes_namespace.apps (expand)" -> "[root] module.cluster.aws_eks_node_group.default (expand)"
		"[root] module.cluster.kubernetes_namespace.apps (expand)" -> "[root] provider[\"registry.terraform.io/hashicorp/kubernetes\"]"
		"[root] module.cluster.kubernetes_secret.db (expand)" -> "[root] module.cluster.kubernetes_namespace.apps (expand)"
		"[root] module.cluster.kubernetes_secret.db (expand)" -> "[root] module.cluster.var.db_secret_arn (expand)"
		"[root] module.cluster.output.cluster_ca_data (expand)" -> "[root] module.cluster.aws_eks_cluster.this (expand)"
		"[root] module.cluster.output.cluster_endpoint (expand)" -> "[root] module.cluster.aws_eks_cluster.this (expand)"
		"[root] module.cluster.output.cluster_name (expand)" -> "[root] module.cluster.aws_eks_cluster.this (expand)"
		"[root] module.cluster.var.db_secret_arn (expand)" -> "[root] module.cluster (expand)"
		"[root] module.cluster.var.db_secret_arn (expand)" -> "[root] module.database.output.secret_arn (expand)"
		"[root] module.cluster.var.name (expand)" -> "[root] local.name_prefix (expand)"
		"[root] module.cluster.var.name (expand)" -> "[root] module.cluster (expand)"
		"[root] module.cluster.var.subnet_ids (expand)" -> "[root] module.cluster (expand)"
		"[root] module.cluster.var.subnet_ids (expand)" -> "[root] module.network.output.private_subnet_ids (expand)"
		"[root] module.cluster.var.tags (expand)" -> "[root] local.tags (expand)"
		"[root] module.cluster.var.tags (expand)" -> "[root] module.cluster (expand)"
		"[root] module.cluster.var.vpc_id (expand)" -> "[root] module.cluster (expand)"
		"[root] module.cluster.var.vpc_id (expand)" -> "[root] module.network.output.vpc_id (expand)"
		"[root] module.database (close)" -> "[root] module.database.aws_secretsmanager_secret_version.db (expand)"
		"[root] module.database (close)" -> "[root] module.database.output.endpoint (expand)"
		"[root] module.database (close)" -> "[root] module.database.output.secret_arn (expand)"
		"[root] module.database.aws_db_instance.this (expand)" -> "[root] module.database.aws_db_subnet_group.this (expand)"
		"[root] module.database.aws_db_instance.this (expand)" -> "[root] module.database.aws_security_group.db (expand)"
		"[root] module.database.aws_db_instance.this (expand)" -> "[root] module.database.random_password.master (expand)"
		"[root] module.database.aws_db_instance.this (expand)" -> "[root] module.database.var.tags (expand)"
		"[root] module.database.aws_db_subnet_group.this (expand)" -> "[root] module.database.var.name (expand)"
		"[root] module.database.aws_db_subnet_group.this (expand)" -> "[root] module.database.var.subnet_ids (expand)"
		"[root] module.database.aws_secretsmanager_secret.db (expand)" -> "[root] module.database.var.name (expand)"
		"[root] module.database.aws_secretsmanager_secret.db (expand)" -> "[root] module.database.var.tags (expand)"
		"[root] module.database.aws_secretsmanager_secret.db (expand)" -> "[root] provider[\"registry.terraform.io/hashicorp/aws\"]"
		"[root] module.database.aws_secretsmanager_secret_version.db (expand)" -> "[root] module.database.aws_secretsmanager_secret.db (expand)"
		"[root] module.database.aws_secretsmanager_secret_version.db (expand)" -> "[root] module.database.random_password.master (expand)"
		"[root] module.database.aws_security_group.db (expand)" -> "[root] module.database.var.name (expand)"
		"[root] module.database.aws_security_group.db (expand)" -> "[root] module.database.var.vpc_id (expand)"
		"[root] module.database.output.endpoint (expand)" -> "[root] module.database.aws_db_instance.this (expand)"
		"[root] module.database.output.secret_arn (expand)" -> "[root] module.database.aws_secretsmanager_secret.db (expand)"
		"[root] module.database.random_password.master (expand)" -> "[root] module.database (expand)"
		"[root] module.database.random_password.master (expand)" -> "[root] provider[\"registry.terraform.io/hashicorp/random\"]"
		"[root] module.database.var.name (expand)" -> "[root] local.name_prefix (expand)"
		"[root] module.database.var.name (expand)" -> "[root] module.database (expand)"
		"[root] module.database.var.subnet_ids (expand)" -> "[root] module.database (expand)"
		"[root] module.database.var.subnet_ids (expand)" -> "[root] module.network.output.private_subnet_ids (expand)"
		"[root] module.database.var.tags (expand)" -> "[root] local.tags (expand)"
		"[root] module.database.var.tags (expand)" -> "[root] module.database (expand)"
		"[root] module.database.var.vpc_id (expand)" -> "[root] module.database (expand)"
		"[root] module.database.var.vpc_id (expand)" -> "[root] module.network.output.vpc_id (expand)"
		"[root] module.network (close)" -> "[root] module.network.aws_route.private_nat (expand)"
		"[root] module.network (close)" -> "[root] module.network.aws_route.public_internet (expand)"
		"[root] module.network (close)" -> "[root] module.network.aws_route_table_association.private (expand)"
		"[root] module.network (close)" -> "[root] module.network.aws_route_table_association.public (expand)"
		"[root] module.network (close)" -> "[root] module.network.module.endpoints (close)"
		"[root] module.network (close)" -> "[root] module.network.output.private_subnet_ids (expand)"
		"[root] module.network (close)" -> "[root] module.network.output.public_subnet_ids (expand)"
		"[root] module.network (close)" -> "[root] module.network.output.vpc_id (expand)"
		"[root] module.network.aws_eip.nat (expand)" -> "[root] module.network.aws_internet_gateway.this (expand)"
		"[root] module.network.aws_internet_gateway.this (expand)" -> "[root] module.network.aws_vpc.this (expand)"
		"[root] module.network.aws_nat_gateway.this (expand)" -> "[root] module.network.aws_eip.nat (expand)"
		"[root] module.network.aws_nat_gateway.this (expand)" -> "[root] module.network.aws_subnet.public (expand)"
		"[root] module.network.aws_route.private_nat (expand)" -> "[root] module.network.aws_nat_gateway.this (expand)"
		"[root] module.network.aws_route.private_nat (expand)" -> "[root] module.network.aws_route_table.private (expand)"
		"[root] module.network.aws_route.public_internet (expand)" -> "[root] module.network.aws_internet_gateway.this (expand)"
		"[root] module.network.aws_route.public_internet (expand)" -> "[root] module.network.aws_route_table.public (expand)"
		"[root] module.network.aws_route_table.private (expand)" -> "[root] module.network.aws_vpc.this (expand)"
		"[root] module.network.aws_route_table.public (expand)" -> "[root] module.network.aws_vpc.this (expand)"
		"[root] module.network.aws_route_table_association.private (expand)" -> "[root] module.network.aws_route_table.private (expand)"
		"[root] module.network.aws_route_table_association.private (expand)" -> "[root] module.network.aws_subnet.private (expand)"
		"[root] module.network.aws_route_table_association.public (expand)" -> "[root] module.network.aws_route_table.public (expand)"
		"[root] module.network.aws_route_table_association.public (expand)" -> "[root] module.network.aws_subnet.public (expand)"
		"[root] module.network.aws_subnet.private (expand)" -> "[root] module.network.aws_vpc.this (expand)"
		"[root] module.network.aws_subnet.private (expand)" -> "[root] module.network.var.azs (expand)"
		"[root] module.network.aws_subnet.public (expand)" -> "[root] module.network.aws_vpc.this (expand)"
		"[root] module.network.aws_subnet.public (expand)" -> "[root] module.network.var.azs (expand)"
		"[root] module.network.aws_vpc.this (expand)" -> "[root] module.network.var.cidr (expand)"
		"[root] module.network.aws_vpc.this (expand)" -> "[root] module.network.var.name (expand)"
		"[root] module.network.aws_vpc.this (expand)" -> "[root] module.network.var.tags (expand)"
		"[root] module.network.aws_vpc.this (expand)" -> "[root] provider[\"registry.terraform.io/hashicorp/aws\"]"
		"[root] module.network.module.endpoints (close)" -> "[root] module.network.module.endpoints.aws_vpc_endpoint.ecr_api (expand)"
		"[root] module.network.module.endpoints (close)" -> "[root] module.network.module.endpoints.output.s3_endpoint_id (expand)"
		"[root] module.network.module.endpoints (expand)" -> "[root] module.network (expand)"
		"[root] module.network.module.endpoints.aws_security_group.endpoints (expand)" -> "[root] module.network.module.endpoints.var.vpc_id (expand)"
		"[root] module.network.module.endpoints.aws_vpc_endpoint.ecr_api (expand)" -> "[root] module.network.module.endpoints.aws_security_group.endpoints (expand)"
		"[root] module.network.module.endpoints.aws_vpc_endpoint.ecr_api (expand)" -> "[root] module.network.module.endpoints.var.subnet_ids (expand)"
		"[root] module.network.module.endpoints.aws_vpc_endpoint.s3 (expand)" -> "[root] module.network.module.endpoints.var.route_table_ids (expand)"
		"[root] module.network.module.endpoints.aws_vpc_endpoint.s3 (expand)" -> "[root] module.network.module.endpoints.var.vpc_id (expand)"
		"[root] module.network.module.endpoints.output.s3_endpoint_id (expand)" -> "[root] module.network.module.endpoints.aws_vpc_endpoint.s3 (expand)"
		"[root] module.network.module.endpoints.var.route_table_ids (expand)" -> "[root] module.network.aws_route_table.private (expand)"
		"[root] module.network.module.endpoints.var.route_table_ids (expand)" -> "[root] module.network.module.endpoints (expand)"
		"[root] module.network.module.endpoints.var.subnet_ids (expand)" -> "[root] module.network.aws_subnet.private (expand)"
		"[root] module.network.module.endpoints.var.subnet_ids (expand)" -> "[root] module.network.module.endpoints (expand)"
		"[root] module.network.module.endpoints.var.vpc_id (expand)" -> "[root] module.network.aws_vpc.this (expand)"
		"[root] module.network.module.endpoints.var.vpc_id (expand)" -> "[root] module.network.module.endpoints (expand)"
		"[root] module.network.output.private_subnet_ids (expand)" -> "[root] module.network.aws_subnet.private (expand)"
		"[root] module.network.output.public_subnet_ids (expand)" -> "[root] module.network.aws_subnet.public (expand)"
		"[root] module.network.output.vpc_id (expand)" -> "[root] module.network.aws_vpc.this (expand)"
		"[root] module.network.var.azs (expand)" -> "[root] data.aws_availability_zones.available (expand)"
		"[root] module.network.var.azs (expand)" -> "[root] module.network (expand)"
		"[root] module.network.var.cidr (expand)" -> "[root] module.network (expand)"
		"[root] module.network.var.cidr (expand)" -> "[root] var.vpc_cidr"
		"[root] module.network.var.name (expand)" -> "[root] local.name_prefix (expand)"
		"[root] module.network.var.name (expand)" -> "[root] module.network (expand)"
		"[root] module.network.var.tags (expand)" -> "[root] local.tags (expand)"
		"[root] module.network.var.tags (expand)" -> "[root] module.network (expand)"
		"[root] output.cluster_endpoint (expand)" -> "[root] module.cluster.output.cluster_endpoint (expand)"
		"[root] output.db_endpoint (expand)" -> "[root] module.database.output.endpoint (expand)"
		"[root] output.vpc_id (expand)" -> "[root] module.network.output.vpc_id (expand)"
		"[root] provider[\"registry.terraform.io/hashicorp/aws\"]" -> "[root] var.region"
		"[root] provider[\"registry.terraform.io/hashicorp/aws\"] (close)" -> "[root] data.aws_eks_cluster_auth.this (expand)"
		"[root] provider[\"registry.terraform.io/hashicorp/aws\"] (close)" -> "[root] module.cluster.aws_eks_node_group.default (expand)"
		"[root] provider[\"registry.terraform.io/hashicorp/aws\"] (close)" -> "[root] module.database.aws_db_instance.this (expand)"
		"[root] provider[\"registry.terraform.io/hashicorp/aws\"] (close)" -> "[root] module.database.aws_secretsmanager_secret_version.db (expand)"
		"[root] provider[\"registry.terraform.io/hashicorp/aws\"] (close)" -> "[root] module.network.aws_route.private_nat (expand)"
		"[root] provider[\"registry.terraform.io/hashicorp/aws\"] (close)" -> "[root] module.network.aws_route.public_internet (expand)"
		"[root] provider[\"registry.terraform.io/hashicorp/aws\"] (close)" -> "[root] module.network.aws_route_table_association.private (expand)"
		"[root] provider[\"registry.terraform.io/hashicorp/aws\"] (close)" -> "[root] module.network.aws_route_table_association.public (expand)"
		"[root] provider[\"registry.terraform.io/hashicorp/aws\"] (close)" -> "[root] module.network.module.endpoints.aws_vpc_endpoint.ecr_api (expand)"
		"[root] provider[\"registry.terraform.io/hashicorp/aws\"] (close)" -> "[root] module.network.module.endpoints.aws_vpc_endpoint.s3 (expand)"
		"[root] provider[\"registry.terraform.io/hashicorp/helm\"]" -> "[root] data.aws_eks_cluster_auth.this (expand)"
		"[root] provider[\"registry.terraform.io/hashicorp/helm\"]" -> "[root] module.cluster.output.cluster_ca_data (expand)"
		"[root] provider[\"registry.terraform.io/hashicorp/helm\"]" -> "[root] module.cluster.output.cluster_endpoint (expand)"
		"[root] provider[\"registry.terraform.io/hashicorp/helm\"] (close)" -> "[root] module.cluster.helm_release.cert_manager (expand)"
		"[root] provider[\"registry.terraform.io/hashicorp/helm\"] (close)" -> "[root] module.cluster.helm_release.ingress_nginx (expand)"
		"[root] provider[\"registry.terraform.io/hashicorp/kubernetes\"]" -> "[root] data.aws_eks_cluster_auth.this (expand)"
		"[root] provider[\"registry.terraform.io/hashicorp/kubernetes\"]" -> "[root] module.cluster.output.cluster_ca_data (expand)"
		"[root] provider[\"registry.terraform.io/hashicorp/kubernetes\"]" -> "[root] module.cluster.output.cluster_endpoint (expand)"
		"[root] provider[\"registry.terraform.io/hashicorp/kubernetes\"] (close)" -> "[root] module.cluster.kubernetes_secret.db (expand)"
		"[root] provider[\"registry.terraform.io/hashicorp/random\"] (close)" -> "[root] module.database.random_password.master (expand)"
		"[root] root" -> "[root] meta.count-boundary (EachMode fixup)"
		"[root] root" -> "[root] module.cluster (close)"
		"[root] root" -> "[root] module.database (close)"
		"[root] root" -> "[root] module.network (close)"
		"[root] root" -> "[root] provider[\"registry.terraform.io/hashicorp/aws\"] (close)"
		"[root] root" -> "[root] provider[\"registry.terraform.io/hashicorp/helm\"] (close)"
		"[root] root" -> "[root] provider[\"registry.terraform.io/hashicorp/kubernetes\"] (close)"
		"[root] root" -> "[root] provider[\"registry.terraform.io/hashicorp/random\"] (close)"
	}
}
`;

/**
 * Modern format (Terraform ≥ 1.7 default): resources and data sources only,
 * one `cluster_module.…` subgraph per module, dependencies bridged.
 */
export const TERRAFORM_SAMPLE = String.raw`digraph G {
  rankdir = "RL";
  node [shape = rect, fontname = "sans-serif"];
  "data.aws_availability_zones.available" [label="data.aws_availability_zones.available"];
  "data.aws_eks_cluster_auth.this" [label="data.aws_eks_cluster_auth.this"];
  subgraph "cluster_module.cluster" {
    label = "module.cluster"
    fontname = "sans-serif"
    "module.cluster.aws_eks_cluster.this" [label="aws_eks_cluster.this"];
    "module.cluster.aws_eks_node_group.default" [label="aws_eks_node_group.default"];
    "module.cluster.aws_iam_role.cluster" [label="aws_iam_role.cluster"];
    "module.cluster.aws_iam_role.node" [label="aws_iam_role.node"];
    "module.cluster.aws_iam_role_policy_attachment.cluster_policy" [label="aws_iam_role_policy_attachment.cluster_policy"];
    "module.cluster.aws_iam_role_policy_attachment.node_cni" [label="aws_iam_role_policy_attachment.node_cni"];
    "module.cluster.aws_iam_role_policy_attachment.node_ecr" [label="aws_iam_role_policy_attachment.node_ecr"];
    "module.cluster.aws_iam_role_policy_attachment.node_worker" [label="aws_iam_role_policy_attachment.node_worker"];
    "module.cluster.helm_release.cert_manager" [label="helm_release.cert_manager"];
    "module.cluster.helm_release.ingress_nginx" [label="helm_release.ingress_nginx"];
    "module.cluster.kubernetes_namespace.apps" [label="kubernetes_namespace.apps"];
    "module.cluster.kubernetes_secret.db" [label="kubernetes_secret.db"];
  }
  subgraph "cluster_module.database" {
    label = "module.database"
    fontname = "sans-serif"
    "module.database.aws_db_instance.this" [label="aws_db_instance.this"];
    "module.database.aws_db_subnet_group.this" [label="aws_db_subnet_group.this"];
    "module.database.aws_secretsmanager_secret.db" [label="aws_secretsmanager_secret.db"];
    "module.database.aws_secretsmanager_secret_version.db" [label="aws_secretsmanager_secret_version.db"];
    "module.database.aws_security_group.db" [label="aws_security_group.db"];
    "module.database.random_password.master" [label="random_password.master"];
  }
  subgraph "cluster_module.network" {
    label = "module.network"
    fontname = "sans-serif"
    "module.network.aws_eip.nat" [label="aws_eip.nat"];
    "module.network.aws_internet_gateway.this" [label="aws_internet_gateway.this"];
    "module.network.aws_nat_gateway.this" [label="aws_nat_gateway.this"];
    "module.network.aws_route.private_nat" [label="aws_route.private_nat"];
    "module.network.aws_route.public_internet" [label="aws_route.public_internet"];
    "module.network.aws_route_table.private" [label="aws_route_table.private"];
    "module.network.aws_route_table.public" [label="aws_route_table.public"];
    "module.network.aws_route_table_association.private" [label="aws_route_table_association.private"];
    "module.network.aws_route_table_association.public" [label="aws_route_table_association.public"];
    "module.network.aws_subnet.private" [label="aws_subnet.private"];
    "module.network.aws_subnet.public" [label="aws_subnet.public"];
    "module.network.aws_vpc.this" [label="aws_vpc.this"];
  }
  subgraph "cluster_module.network.module.endpoints" {
    label = "module.network.module.endpoints"
    fontname = "sans-serif"
    "module.network.module.endpoints.aws_security_group.endpoints" [label="aws_security_group.endpoints"];
    "module.network.module.endpoints.aws_vpc_endpoint.ecr_api" [label="aws_vpc_endpoint.ecr_api"];
    "module.network.module.endpoints.aws_vpc_endpoint.s3" [label="aws_vpc_endpoint.s3"];
  }
  "data.aws_eks_cluster_auth.this" -> "module.cluster.aws_eks_cluster.this";
  "module.cluster.aws_eks_cluster.this" -> "module.cluster.aws_iam_role_policy_attachment.cluster_policy";
  "module.cluster.aws_eks_cluster.this" -> "module.network.aws_subnet.private";
  "module.cluster.aws_eks_node_group.default" -> "module.cluster.aws_eks_cluster.this";
  "module.cluster.aws_eks_node_group.default" -> "module.cluster.aws_iam_role_policy_attachment.node_cni";
  "module.cluster.aws_eks_node_group.default" -> "module.cluster.aws_iam_role_policy_attachment.node_ecr";
  "module.cluster.aws_eks_node_group.default" -> "module.cluster.aws_iam_role_policy_attachment.node_worker";
  "module.cluster.aws_iam_role_policy_attachment.cluster_policy" -> "module.cluster.aws_iam_role.cluster";
  "module.cluster.aws_iam_role_policy_attachment.node_cni" -> "module.cluster.aws_iam_role.node";
  "module.cluster.aws_iam_role_policy_attachment.node_ecr" -> "module.cluster.aws_iam_role.node";
  "module.cluster.aws_iam_role_policy_attachment.node_worker" -> "module.cluster.aws_iam_role.node";
  "module.cluster.helm_release.cert_manager" -> "data.aws_eks_cluster_auth.this";
  "module.cluster.helm_release.cert_manager" -> "module.cluster.aws_eks_cluster.this";
  "module.cluster.helm_release.cert_manager" -> "module.cluster.aws_eks_node_group.default";
  "module.cluster.helm_release.ingress_nginx" -> "data.aws_eks_cluster_auth.this";
  "module.cluster.helm_release.ingress_nginx" -> "module.cluster.aws_eks_cluster.this";
  "module.cluster.helm_release.ingress_nginx" -> "module.cluster.kubernetes_namespace.apps";
  "module.cluster.kubernetes_namespace.apps" -> "data.aws_eks_cluster_auth.this";
  "module.cluster.kubernetes_namespace.apps" -> "module.cluster.aws_eks_cluster.this";
  "module.cluster.kubernetes_namespace.apps" -> "module.cluster.aws_eks_node_group.default";
  "module.cluster.kubernetes_secret.db" -> "module.cluster.kubernetes_namespace.apps";
  "module.cluster.kubernetes_secret.db" -> "module.database.aws_secretsmanager_secret.db";
  "module.database.aws_db_instance.this" -> "module.database.aws_db_subnet_group.this";
  "module.database.aws_db_instance.this" -> "module.database.aws_security_group.db";
  "module.database.aws_db_instance.this" -> "module.database.random_password.master";
  "module.database.aws_db_subnet_group.this" -> "module.network.aws_subnet.private";
  "module.database.aws_secretsmanager_secret_version.db" -> "module.database.aws_secretsmanager_secret.db";
  "module.database.aws_secretsmanager_secret_version.db" -> "module.database.random_password.master";
  "module.database.aws_security_group.db" -> "module.network.aws_vpc.this";
  "module.network.aws_eip.nat" -> "module.network.aws_internet_gateway.this";
  "module.network.aws_internet_gateway.this" -> "module.network.aws_vpc.this";
  "module.network.aws_nat_gateway.this" -> "module.network.aws_eip.nat";
  "module.network.aws_nat_gateway.this" -> "module.network.aws_subnet.public";
  "module.network.aws_route.private_nat" -> "module.network.aws_nat_gateway.this";
  "module.network.aws_route.private_nat" -> "module.network.aws_route_table.private";
  "module.network.aws_route.public_internet" -> "module.network.aws_internet_gateway.this";
  "module.network.aws_route.public_internet" -> "module.network.aws_route_table.public";
  "module.network.aws_route_table.private" -> "module.network.aws_vpc.this";
  "module.network.aws_route_table.public" -> "module.network.aws_vpc.this";
  "module.network.aws_route_table_association.private" -> "module.network.aws_route_table.private";
  "module.network.aws_route_table_association.private" -> "module.network.aws_subnet.private";
  "module.network.aws_route_table_association.public" -> "module.network.aws_route_table.public";
  "module.network.aws_route_table_association.public" -> "module.network.aws_subnet.public";
  "module.network.aws_subnet.private" -> "data.aws_availability_zones.available";
  "module.network.aws_subnet.private" -> "module.network.aws_vpc.this";
  "module.network.aws_subnet.public" -> "data.aws_availability_zones.available";
  "module.network.aws_subnet.public" -> "module.network.aws_vpc.this";
  "module.network.module.endpoints.aws_security_group.endpoints" -> "module.network.aws_vpc.this";
  "module.network.module.endpoints.aws_vpc_endpoint.ecr_api" -> "module.network.aws_subnet.private";
  "module.network.module.endpoints.aws_vpc_endpoint.ecr_api" -> "module.network.module.endpoints.aws_security_group.endpoints";
  "module.network.module.endpoints.aws_vpc_endpoint.s3" -> "module.network.aws_route_table.private";
  "module.network.module.endpoints.aws_vpc_endpoint.s3" -> "module.network.aws_vpc.this";
}
`;
