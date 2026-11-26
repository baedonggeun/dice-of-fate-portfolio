// GC 할당 측정: 2026-08-11 최적화 커밋 3개의 변경 전·후 코드를 같은 입력으로 돌려 호출 1번당 할당 바이트를 잰다.
// 원본에서 Unity 타입(ScriptableObject, Mathf, Random)만 일반 C#으로 바꿨고, 할당이 생기는 줄은 원본 그대로다.
// 변경 전 코드는 커밋 a97614aa · 1642f85f · 4946a515의 diff에서, 변경 후 코드는 현재 코드에서 옮겼다.
using System;
using System.Collections.Generic;
using System.Linq;

enum SynergyType { None = 0, Greedy = 9, FireSpirit = 10, WaterSpirit = 11, WindSpirit = 12, Saint = 13, Vampire = 14 }

class ItemData { public string itemId; public List<SynergyType> synergies = new List<SynergyType>(); }
class ItemInstance { public ItemData data; public bool battleSealed = false; }
class DiceSO
{
    public int faceCount = 6;
    static readonly Random rng = new Random(7);
    public int Roll() { return rng.Next(1, faceCount + 1); }
}
struct DiceRange { public int diceMin, diceMax, criticalValue; }

static class Bench
{
    static int sink;
    static readonly Random rng = new Random(11);

    // ---------- 1. SynergyController.Recalculate — 슬롯이 바뀔 때마다 (a97614aa) ----------
    // 바뀌지 않은 티어 계산·UI 갱신은 뺐다.
    static readonly Dictionary<SynergyType, int> synergyCounts = new Dictionary<SynergyType, int>();

    static void SynergyBefore(IReadOnlyList<ItemInstance> weaponSlots)
    {
        synergyCounts.Clear();
        var uniquePerTag = new Dictionary<SynergyType, HashSet<string>>();
        void CollectSynergies(IReadOnlyList<ItemInstance> slots)
        {
            foreach (var inst in slots)
            {
                if (inst?.data == null) continue;
                if (inst.battleSealed) continue;
                foreach (var tag in inst.data.synergies)
                {
                    if (tag == SynergyType.None) continue;
                    if (!uniquePerTag.ContainsKey(tag))
                        uniquePerTag[tag] = new HashSet<string>();
                    uniquePerTag[tag].Add(inst.data.itemId);
                }
            }
        }
        CollectSynergies(weaponSlots);
        foreach (var kvp in uniquePerTag)
            synergyCounts[kvp.Key] = kvp.Value.Count;

        var displayCounts = new Dictionary<SynergyType, int>(synergyCounts.Count);
        foreach (var kvp in synergyCounts)
            displayCounts[kvp.Key] = kvp.Value;
        sink += displayCounts.Count;
    }

    static readonly Dictionary<SynergyType, HashSet<string>> _uniquePerTag = new Dictionary<SynergyType, HashSet<string>>();
    static readonly Dictionary<SynergyType, int> _displayCounts = new Dictionary<SynergyType, int>();

    static void SynergyAfter(IReadOnlyList<ItemInstance> weaponSlots)
    {
        synergyCounts.Clear();
        foreach (var hs in _uniquePerTag.Values) hs.Clear();
        void CollectSynergies(IReadOnlyList<ItemInstance> slots)
        {
            foreach (var inst in slots)
            {
                if (inst?.data == null) continue;
                if (inst.battleSealed) continue;
                foreach (var tag in inst.data.synergies)
                {
                    if (tag == SynergyType.None) continue;
                    if (!_uniquePerTag.TryGetValue(tag, out var set))
                    {
                        set = new HashSet<string>();
                        _uniquePerTag[tag] = set;
                    }
                    set.Add(inst.data.itemId);
                }
            }
        }
        CollectSynergies(weaponSlots);
        foreach (var kvp in _uniquePerTag)
            synergyCounts[kvp.Key] = kvp.Value.Count;

        _displayCounts.Clear();
        foreach (var kvp in synergyCounts)
            _displayCounts[kvp.Key] = kvp.Value;
        sink += _displayCounts.Count;
    }

    // ---------- 2. 적 턴 주사위 고르기 — 적 턴마다 (1642f85f) ----------
    const float CRIT_SCORE = 3f, HIT_SCORE = 1f;
    static float[,] _vtBuffer;

    static (List<int> indices, List<int> values) SelectAndRollBefore(List<DiceSO> dice, DiceRange range)
    {
        var indices = new List<int>();
        var values = new List<int>();
        if (dice == null || dice.Count == 0)
            return (indices, values);
        int maxSum = MaxSum(dice, range);
        float[,] V = BuildValueTable(dice, range, maxSum);
        int currentSum = 0;
        for (int i = 0; i < dice.Count; i++)
        {
            if (dice[i] == null) continue;
            if (ShouldRoll(V, dice[i].faceCount, i, currentSum, maxSum))
            {
                int rolled = dice[i].Roll();
                currentSum = Math.Min(currentSum + rolled, maxSum);
                indices.Add(i);
                values.Add(rolled);
            }
        }
        return (indices, values);
    }

    static void SelectAndRollAfter(List<DiceSO> dice, DiceRange range, List<int> outIndices, List<int> outValues)
    {
        outIndices.Clear();
        outValues.Clear();
        if (dice == null || dice.Count == 0) return;
        int maxSum = MaxSum(dice, range);
        float[,] V = BuildValueTable(dice, range, maxSum);
        int currentSum = 0;
        for (int i = 0; i < dice.Count; i++)
        {
            if (dice[i] == null) continue;
            if (ShouldRoll(V, dice[i].faceCount, i, currentSum, maxSum))
            {
                int rolled = dice[i].Roll();
                currentSum = Math.Min(currentSum + rolled, maxSum);
                outIndices.Add(i);
                outValues.Add(rolled);
            }
        }
    }

    static void EnemyTurnBefore(List<DiceSO> enemyDice, DiceRange diceRange)
    {
        int roll = 0;
        var selectedIndices = new List<int>();
        var rollValues = new List<int>();
        (selectedIndices, rollValues) = SelectAndRollBefore(enemyDice, diceRange);
        foreach (var v in rollValues) roll += v;
        sink += roll + selectedIndices.Count;
    }

    static readonly List<int> _selectedIndices = new List<int>(), _rollValues = new List<int>(), _tempIndices = new List<int>();

    static void EnemyTurnAfter(List<DiceSO> enemyDice, DiceRange diceRange)
    {
        int roll = 0;
        SelectAndRollAfter(enemyDice, diceRange, _selectedIndices, _rollValues);
        foreach (var v in _rollValues) roll += v;
        sink += roll + _selectedIndices.Count;
    }

    // 봉인 대상 고르기 — 적이 봉인을 쓸 때
    static void SealBefore(IReadOnlyList<ItemInstance> weapons)
    {
        var candidates = new List<int>();
        for (int i = 0; i < weapons.Count; i++)
            if (weapons[i] != null && !weapons[i].battleSealed)
                candidates.Add(i);
        if (candidates.Count == 0) return;
        sink += candidates[rng.Next(0, candidates.Count)];
    }

    static void SealAfter(IReadOnlyList<ItemInstance> weapons)
    {
        _tempIndices.Clear();
        for (int i = 0; i < weapons.Count; i++)
            if (weapons[i] != null && !weapons[i].battleSealed)
                _tempIndices.Add(i);
        if (_tempIndices.Count == 0) return;
        sink += _tempIndices[rng.Next(0, _tempIndices.Count)];
    }

    static int MaxSum(List<DiceSO> dice, DiceRange range)
    {
        int maxSum = 0;
        foreach (var d in dice)
            if (d != null) maxSum += d.faceCount;
        return Math.Max(maxSum, Math.Max(range.criticalValue, range.diceMax));
    }

    static bool ShouldRoll(float[,] V, int faces, int i, int currentSum, int maxSum)
    {
        float skipEV = GetV(V, i + 1, currentSum, maxSum);
        float rollEV = 0f;
        for (int face = 1; face <= faces; face++)
            rollEV += GetV(V, i + 1, currentSum + face, maxSum);
        return rollEV / faces >= skipEV;
    }

    static float[,] BuildValueTable(List<DiceSO> dice, DiceRange range, int maxSum)
    {
        int n = dice.Count;
        int rows = n + 1, cols = maxSum + 1;
        if (_vtBuffer == null || _vtBuffer.GetLength(0) < rows || _vtBuffer.GetLength(1) < cols)
            _vtBuffer = new float[rows, cols];
        else
            Array.Clear(_vtBuffer, 0, _vtBuffer.Length);
        var V = _vtBuffer;
        for (int sum = 0; sum <= maxSum; sum++)
            V[n, sum] = sum == range.criticalValue ? CRIT_SCORE : (sum >= range.diceMin && sum <= range.diceMax ? HIT_SCORE : 0f);
        for (int i = n - 1; i >= 0; i--)
        {
            if (dice[i] == null)
            {
                for (int sum = 0; sum <= maxSum; sum++) V[i, sum] = V[i + 1, sum];
                continue;
            }
            int faces = dice[i].faceCount;
            for (int sum = 0; sum <= maxSum; sum++)
            {
                float rollEV = 0f;
                for (int face = 1; face <= faces; face++)
                    rollEV += GetV(V, i + 1, sum + face, maxSum);
                V[i, sum] = Math.Max(V[i + 1, sum], rollEV / faces);
            }
        }
        return V;
    }

    static float GetV(float[,] V, int i, int sum, int maxSum)
    {
        if (sum > maxSum) return 0f;
        return V[i, Math.Max(0, Math.Min(sum, maxSum))];
    }

    // ---------- 3. 보스 순서·스테이지 판정 — 공격마다 (4946a515) ----------
    static readonly int[] bossStageIndices = { 15, 3, 18, 7, 11 }; // 설정 에셋 대신 임의의 보스 자리 5개
    static int encounterIndex = 8;

    static int GetBossOrderBefore(int encounterIdx)
    {
        var bossIndices = bossStageIndices;
        if (bossIndices == null || bossIndices.Length == 0) return 0;
        var sorted = (int[])bossIndices.Clone();
        Array.Sort(sorted);
        for (int i = 0; i < sorted.Length; i++)
            if (sorted[i] == encounterIdx) return i;
        return 0;
    }

    static bool IsStage2PlusBefore()
    {
        if (bossStageIndices == null || bossStageIndices.Length == 0) return false;
        return encounterIndex > bossStageIndices.Min();
    }

    static int[] _sortedBossIndices; // MapManager.GenerateMap에서 한 번만 정렬해 둔다

    static int GetBossOrderAfter(int encounterIdx)
    {
        for (int i = 0; i < _sortedBossIndices.Length; i++)
            if (_sortedBossIndices[i] == encounterIdx) return i;
        return 0;
    }

    static bool IsStage2PlusAfter() { return _sortedBossIndices.Length > 0 && encounterIndex > _sortedBossIndices[0]; }

    // ---------- 측정 ----------
    static readonly System.Reflection.MethodInfo allocMethod = typeof(GC).GetMethod("GetAllocatedBytesForCurrentThread");

    static double BytesPerCall(Action body, int iters)
    {
        for (int i = 0; i < 2000; i++) body(); // JIT과 첫 실행 때만 생기는 할당은 빼고 잰다
        if (allocMethod != null)
        {
            long b = (long)allocMethod.Invoke(null, null);
            for (int i = 0; i < iters; i++) body();
            return ((long)allocMethod.Invoke(null, null) - b) / (double)iters;
        }
        // 대체 방법: GC가 일어나지 않은 묶음만 골라 힙 증가량을 평균 낸다
        long total = 0; int valid = 0;
        for (int batch = 0; batch < iters / 1000; batch++)
        {
            int gc = GC.CollectionCount(0);
            long m = GC.GetTotalMemory(false);
            for (int i = 0; i < 1000; i++) body();
            long d = GC.GetTotalMemory(false) - m;
            if (GC.CollectionCount(0) == gc && d >= 0) { total += d; valid += 1000; }
        }
        return valid == 0 ? double.NaN : total / (double)valid;
    }

    static void Row(string name, string when, Action before, Action after)
    {
        const int N = 200000;
        double b = BytesPerCall(before, N), a = BytesPerCall(after, N);
        Console.WriteLine("| " + name + " | " + when + " | " + b.ToString("0") + " B | " + a.ToString("0") + " B |");
    }

    static void Main()
    {
        // 입력: 무기 칸 5개 가운데 4개에 무기(시너지 4종), 적 주사위 3개(6면)
        var slots = new List<ItemInstance>
        {
            Weapon("sword_01", SynergyType.WaterSpirit, SynergyType.Greedy),
            Weapon("staff_02", SynergyType.WaterSpirit),
            Weapon("bow_03", SynergyType.FireSpirit),
            Weapon("sword_04", SynergyType.FireSpirit, SynergyType.Saint),
            null,
        };
        IReadOnlyList<ItemInstance> weaponSlots = slots;
        var enemyDice = new List<DiceSO> { new DiceSO(), new DiceSO(), new DiceSO() };
        var range = new DiceRange { diceMin = 6, diceMax = 14, criticalValue = 18 };
        _sortedBossIndices = (int[])bossStageIndices.Clone();
        Array.Sort(_sortedBossIndices);

        var mono = Type.GetType("Mono.Runtime");
        var name = mono?.GetMethod("GetDisplayName", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static);
        Console.WriteLine("런타임: " + (name != null ? "Mono " + name.Invoke(null, null) : Environment.Version.ToString())
            + " · 측정: " + (allocMethod != null ? "GC.GetAllocatedBytesForCurrentThread" : "GC.GetTotalMemory (GC 없는 묶음 평균)"));
        Console.WriteLine();
        Console.WriteLine("| 바꾼 곳 | 불리는 때 | 변경 전 | 변경 후 |");
        Console.WriteLine("|---|---|---|---|");
        Row("시너지 재계산 `SynergyController.Recalculate`", "슬롯이 바뀔 때마다", () => SynergyBefore(weaponSlots), () => SynergyAfter(weaponSlots));
        Row("적 주사위 고르기 `EnemyDiceCalculator.SelectAndRoll`", "적 턴마다", () => EnemyTurnBefore(enemyDice, range), () => EnemyTurnAfter(enemyDice, range));
        Row("봉인 대상 고르기 `EnemyTurnController`", "적이 봉인을 쓸 때", () => SealBefore(weaponSlots), () => SealAfter(weaponSlots));
        Row("보스 순서 + 2스테이지 판정 `GetBossOrder`·`IsStage2Plus`", "공격마다", () => { sink += GetBossOrderBefore(encounterIndex); sink += IsStage2PlusBefore() ? 1 : 0; }, () => { sink += GetBossOrderAfter(encounterIndex); sink += IsStage2PlusAfter() ? 1 : 0; });
        Console.WriteLine();
        Console.WriteLine("(호출 " + 200000 + "번 평균, 확인용 합계 " + (sink & 0xFFFF) + ")");
    }

    static ItemInstance Weapon(string id, params SynergyType[] tags)
    {
        var d = new ItemData { itemId = id };
        d.synergies.AddRange(tags);
        return new ItemInstance { data = d };
    }
}
