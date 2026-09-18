from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
import re

class ATSService:
    @staticmethod
    def calculate_ats_score(resume_text: str, job_description: str) -> dict:
        """
        Calculates ATS compatibility score between Resume Text and Job Description
        using TF-IDF vectorization and cosine similarity.
        """
        if not resume_text or not job_description:
            return {"ats_score": 0.0, "matched_keywords": [], "missing_keywords": []}

        # Vectorize using TF-IDF
        vectorizer = TfidfVectorizer(stop_words='english')
        tfidf_matrix = vectorizer.fit_transform([resume_text, job_description])
        
        # Calculate Cosine Similarity score
        similarity = cosine_similarity(tfidf_matrix[0:1], tfidf_matrix[1:2])[0][0]
        score_percentage = round(float(similarity) * 100, 2)

        # Extract keyword matches
        feature_names = vectorizer.get_feature_names_out()
        resume_vec = tfidf_matrix[0].toarray()[0]
        jd_vec = tfidf_matrix[1].toarray()[0]

        matched = []
        missing = []
        for idx, name in enumerate(feature_names):
            if jd_vec[idx] > 0:
                if resume_vec[idx] > 0:
                    matched.append(name)
                else:
                    missing.append(name)

        return {
            "ats_score": score_percentage,
            "matched_keywords": matched[:15],
            "missing_keywords": missing[:15]
        }
