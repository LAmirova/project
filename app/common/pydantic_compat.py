from __future__ import annotations


def model_validate_compat(model_cls, value):
    validator = getattr(model_cls, "model_validate", None)
    if callable(validator):
        return validator(value)
    return model_cls.from_orm(value)
