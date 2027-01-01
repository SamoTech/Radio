"""Regression gates for scheduled catalog refresh and Cloudflare Git deployment."""
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
PIPELINE = ROOT / ".github" / "workflows" / "update-data.yml"


class PagesDeployModeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = PIPELINE.read_text(encoding="utf-8")

    def test_schedule_still_refreshes_stations_and_sdr(self):
        self.assertIn('cron: "17 2 * * *"', self.source)
        self.assertIn('cron: "11 */6 * * *"', self.source)
        self.assertIn('echo "mode=stations" >> "$GITHUB_OUTPUT"', self.source)
        self.assertIn('echo "mode=sdr" >> "$GITHUB_OUTPUT"', self.source)

    def test_manual_refresh_choices_are_preserved(self):
        self.assertIn("options: [all, stations, sdr]", self.source)
        self.assertIn('echo "mode=${{ inputs.mode }}" >> "$GITHUB_OUTPUT"', self.source)

    def test_code_push_does_not_launch_legacy_deployment_or_crawler(self):
        self.assertNotIn("\n  push:", self.source)
        self.assertIn("run: node --check js/app.js", self.source)
        self.assertNotIn("pages: write", self.source)
        self.assertNotIn("scripts/pages_deploy.py", self.source)
        self.assertNotIn("actions/upload-pages-artifact", self.source)
        # Existing regular CI still gates pull requests and push changes.
        ci = (ROOT / ".github/workflows/ci.yml").read_text()
        self.assertIn("pull_request:", ci)
        self.assertIn("push:", ci)

    def test_exact_merged_sha_and_cloudflare_verification_are_required(self):
        self.assertIn('select(.merged == true) | .sha', self.source)
        self.assertIn('needs.merge-generated.outputs.source_sha', self.source)
        self.assertIn("scripts/stage_production.py --hub", self.source)
        self.assertIn("scripts/deployment_provenance.py stamp", self.source)
        self.assertIn("scripts/deployment_provenance.py verify --cloudflare", self.source)

    def test_candidate_audit_never_probes_unpublished_candidate_as_live(self):
        audit = (ROOT / ".github/workflows/sitemap-audit.yml").read_text()
        self.assertIn("scripts/stage_production.py --hub", audit)
        self.assertIn("if: github.event_name == 'workflow_dispatch'", audit)
        self.assertIn("--live", audit)


if __name__ == "__main__":
    unittest.main()
