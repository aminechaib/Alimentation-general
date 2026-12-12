<?php

namespace App\Support;

use Illuminate\Support\Carbon;

class Reference
{
    /**
     * Generate a sequential, human readable document reference.
     * Format: PREFIX-YYYYMMDD-00001
     */
    public static function next(string $prefix, string $modelClass, ?Carbon $date = null): string
    {
        $date = $date ?: now();
        $base = $prefix.'-'.$date->format('Ymd').'-';

        $query = $modelClass::query();
        if (method_exists($modelClass, 'withTrashed')) {
            $query = $modelClass::withTrashed();
        }

        $last = (clone $query)
            ->where('reference', 'like', $base.'%')
            ->orderByDesc('reference')
            ->value('reference');

        $sequence = 1;
        if (is_string($last) && preg_match('/(\d+)$/', $last, $m)) {
            $sequence = ((int) $m[1]) + 1;
        }

        do {
            $reference = $base.str_pad((string) $sequence, 5, '0', STR_PAD_LEFT);
            $sequence++;
            $exists = (clone $query)->where('reference', $reference)->exists();
        } while ($exists);

        return $reference;
    }
}
