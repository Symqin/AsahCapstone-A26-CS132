import unittest
from pathlib import Path

from app import classifier

MODELS = Path(__file__).resolve().parent.parent / "models"


class NormalizeTest(unittest.TestCase):
    def test_sama_dengan_preprocess_training(self):
        from training.preprocess import LABELS, normalize
        self.assertEqual(LABELS, classifier.LABELS)
        for s in ["  Halo   KAK\n", "Menu\tapa aja??", "PO H-2"]:
            self.assertEqual(normalize(s), classifier.normalize(s))


@unittest.skipUnless((MODELS / "intent_clf.joblib").exists(), "model belum dilatih")
class LoadTest(unittest.TestCase):
    def test_model_termuat_dan_prediksi_valid(self):
        clf = classifier.load_classifier(MODELS)
        p = clf.predict("halo kak")
        self.assertIn(p.intent, classifier.LABELS)
        self.assertAlmostEqual(sum(p.scores.values()), 1.0, places=2)
        self.assertEqual(set(p.scores), set(classifier.LABELS))


if __name__ == "__main__":
    unittest.main()
