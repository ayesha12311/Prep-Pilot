class ReadinessService:
    @staticmethod
    def calculate_overall_readiness(ats_score: float | None, aptitude_score: float | None = None, interview_score: float | None = None) -> dict:
        """
        Calculates Overall Combined Readiness score based on completed modules.
        Keeps individual reports separate and transparent without collapsing into an opaque number.
        """
        completed_modules = 0
        total_weight = 0.0
        weighted_sum = 0.0

        if ats_score is not None:
            weighted_sum += ats_score * 0.4
            total_weight += 0.4
            completed_modules += 1

        if aptitude_score is not None:
            weighted_sum += aptitude_score * 0.3
            total_weight += 0.3
            completed_modules += 1

        if interview_score is not None:
            weighted_sum += interview_score * 0.3
            total_weight += 0.3
            completed_modules += 1

        overall_score = round(weighted_sum / total_weight) if total_weight > 0 else 0.0

        return {
            "ats_score": ats_score,
            "aptitude_score": aptitude_score,
            "interview_score": interview_score,
            "overall_readiness_score": overall_score,
            "completed_modules_count": completed_modules
        }
