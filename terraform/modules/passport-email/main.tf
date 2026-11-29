variable "enabled" { type = bool }
variable "domain" { type = string }
variable "zone_id" { type = string }
data "aws_caller_identity" "current" {}
data "aws_region" "current" {}

resource "aws_ses_domain_identity" "passport" {
  count  = var.enabled ? 1 : 0
  domain = var.domain
}
resource "aws_ses_domain_dkim" "passport" {
  count  = var.enabled ? 1 : 0
  domain = aws_ses_domain_identity.passport[0].domain
}
resource "cloudflare_dns_record" "verification" {
  count   = var.enabled ? 1 : 0
  zone_id = var.zone_id
  name    = "_amazonses.${var.domain}"
  type    = "TXT"
  content = aws_ses_domain_identity.passport[0].verification_token
  ttl     = 300
}
resource "cloudflare_dns_record" "dkim" {
  count   = var.enabled ? 3 : 0
  zone_id = var.zone_id
  name    = "${aws_ses_domain_dkim.passport[0].dkim_tokens[count.index]}._domainkey.${var.domain}"
  type    = "CNAME"
  content = "${aws_ses_domain_dkim.passport[0].dkim_tokens[count.index]}.dkim.amazonses.com"
  ttl     = 300
  proxied = false
}
resource "aws_ses_domain_identity_verification" "passport" {
  count      = var.enabled ? 1 : 0
  domain     = aws_ses_domain_identity.passport[0].domain
  depends_on = [cloudflare_dns_record.verification, cloudflare_dns_record.dkim]
}
output "sender" {
  value      = var.enabled ? "noreply@${var.domain}" : ""
  depends_on = [aws_ses_domain_identity_verification.passport]
}
output "identity_arn" { value = var.enabled ? "arn:aws:ses:${data.aws_region.current.name}:${data.aws_caller_identity.current.account_id}:identity/${var.domain}" : "" }

terraform {
  required_providers {
    aws        = { source = "hashicorp/aws" }
    cloudflare = { source = "cloudflare/cloudflare" }
  }
}
