<img src="img/key-art.png" width="110" align="right" alt="Dice of Fate 키 아트">

# Dice of Fate: Aether Chronicles

무기에 주사위를 달아 굴려 싸우는 턴제 전략 게임. 친구와 둘이 Unity 6로 만들었고, 게임 코드는 내가 맡았다.

<p align="center">
  <a href="https://youtu.be/d_l7lOozu9s"><img src="https://img.youtube.com/vi/d_l7lOozu9s/maxresdefault.jpg" width="720" alt="플레이 영상 보기 (YouTube, 53초)"></a><br>
  <sub>▶ 이미지를 누르면 플레이 영상(53초)이 YouTube에서 열린다</sub>
</p>

| | |
|---|---|
| 플레이 영상 | [YouTube에서 보기 (53초)](https://youtu.be/d_l7lOozu9s) |
| 구현 지도 | [한 판의 흐름과 구현한 시스템을 펼쳐 보는 지도](https://baedonggeun.github.io/dice-of-fate-portfolio/implementation-map.html) |
| PDF 포트폴리오 | [baedonggeun-portfolio.pdf](baedonggeun-portfolio.pdf) (8쪽) |
| 기간 | 2026.02 ~ 2026.11 (약 9개월) |
| 인원 | 2인 개발 · 본인 담당: 게임 코드와 에디터 확장 (지금 코드 줄 기준 게임 코드 99%, 에디터 확장 100% — git blame) |
| 엔진 · 언어 | Unity 6 (6000.3.9f1) · C# |
| 플랫폼 | Windows · Steam 출시 준비 |
| 규모 | 게임 코드 C# 307파일 28,861줄 · 에디터 확장 29파일 5,016줄 · 커밋 1,706개 (본인 1,627개) |
| 연락처 | [bg94818@naver.com](mailto:bg94818@naver.com) |

## 목차

1. [한눈에 보기](#한눈에-보기)
2. [핵심 구현](#핵심-구현)
3. [트러블슈팅](#트러블슈팅)
4. [설계 규칙](#설계-규칙)
5. [출시 준비](#출시-준비)
6. [연락처](#연락처)

---

## 한눈에 보기

[![구현 지도 전체 모습](img/map-overview.png)](https://baedonggeun.github.io/dice-of-fate-portfolio/implementation-map.html)

타이틀 → 튜토리얼·새 런·이어하기 → **런**(맵 노드마다 콘텐츠 → 전투 → 보상) → 엔딩 → 타이틀로 한 판이 돈다. 아래 **공통 기반** 상자는 모든 단계가 함께 쓰는 구조다. 지도에서 노드를 누르면 그 기능이 하는 일, 구현 포인트, 코드 위치가 뜨고, ★는 아래 핵심 구현 6개다.

---

## 핵심 구현

### 1. 씬 하나 위의 계층형 상태 머신

- 상태마다 자기 아래 상태를 담는 상태 머신을 가진다. 루트 상태 4개(타이틀·튜토리얼·플레이·엔딩) 아래에 콘텐츠·전투가, 전투 아래에 플레이어 턴·적 턴이 있다.
- 씬은 하나다. 씬을 불러오지 않고 상태만 바꿔 단계 사이를 오간다.
- 버튼과 전투 결과는 `FlowRequest` 값으로 요청만 보낸다. 게임 관리자가 창 토글·연출을 처리하고 나머지를 흐름 지휘자에 넘기므로, 상태 교체는 한 곳에서만 일어난다.

```csharp
// StateMachine.cs — 상태 교체는 여기 한 곳에서만 한다
public void Set(State newState, bool forceReset = false, bool forceCancel = false)
{
    if (newState == null) return;

    if (newState != state || forceReset)
    {
        if (!forceCancel)
            state?.ExitBranch();   // 지금 상태와 그 아래 상태를 모두 끝낸다
        state = newState;
        state.Initialize(this);
        state.Enter();
    }
}
```

### 2. 관리자는 한 벌, 일은 서비스로

- 관리자는 팀원이 만든 `MonoSingleton<T>` 기반 클래스로 하나만 유지한다. 그 위에서 나는 관리자가 일을 MonoBehaviour가 아닌 서비스 클래스에 나눠 맡는 구조를 만들었다. 런 관리자는 서비스 8개(슬롯·경제·가챠·상점·상점 상태·속성 보관함·무기 스펙·런 통계), 전투 관리자는 6개를 쓴다.
- 런 관리자는 값을 읽을 때는 서비스에 위임하고, 값이 바뀌면 이벤트 9개(골드 변경, 슬롯 변경 등)로 알린다. 켜져 있는 화면이 이를 구독해 다시 그린다.
- 설정 값은 ScriptableObject 에셋으로 나누고, 데이터 관리자가 그 가운데 11개를 들고 시작할 때 조회 캐시를 만든다. 예: 조합 규칙 38개를 (무기, 속성) → 결과 표로 만들어 두고 조합할 때 바로 찾는다.

```csharp
// RunManager.cs (발췌)
private SlotService slots;
private EconomyService economy;
// ... 가챠·상점·속성 보관함·상점 상태 서비스 (생략)
public WeaponSpecService WeaponSpecs { get; } = new WeaponSpecService();
public RunStatsService Stats { get; } = new RunStatsService();

public IReadOnlyList<ItemInstance> WeaponSlots => slots.WeaponSlots;   // 읽기는 서비스에 위임
public int Gold => economy.Gold;

public event Action<int> OnGoldChanged;   // 값이 바뀌면 알린다 (이벤트 9개 가운데 일부)
public event Action OnSlotsChanged;

protected override void InitSingleton()
{
    base.InitSingleton();
    slots = new SlotService(MAX_WEAPON_SLOTS, INITIAL_WEAPON_SLOTS);
    economy = new EconomyService(startingGold, startingGachaTickets);
    gacha = new GachaService();
    shop = new ShopService();
    attributeStack = new AttributeStackService();
    shopState = new ShopStateService();
    // ... (생략)
}
```

### 3. 상태가 화면을 정하는 UI 구조

- 상태가 바뀌면 UI 관리자가 `UIConfig` 에셋에 적힌 그 상태의 화면 prefab을 만들고, 보이고, 지운다(`UIManager.OnStateEntered` / `OnStateExited`). 메뉴 창은 처음 누를 때 만들고, 열려 있는 동안 시간 배율을 0으로 둔다.
- 화면 스크립트는 `UIBinderBase`를 상속한다. 켜질 때 구독하고 지금 값으로 한 번 그리고, 꺼질 때 구독을 푼다. 구독과 해제를 추상 메서드 짝으로 구현하게 했다.
- 클래스 이름 접미사로 책임을 나눴다: View(참조만) · UIBinder(이벤트 → UI) · Controller(로직) · Sequence(연출). [설계 규칙](#설계-규칙) 참고.

```csharp
// UIBinderBase.cs (발췌)
public abstract class UIBinderBase : MonoBehaviour
{
    protected virtual void OnEnable()
    {
        EnsureInitialized();
        Subscribe();
        SyncState();          // 켜지는 순간 지금 값으로 한 번 그린다
    }

    protected virtual void OnDisable()
    {
        Unsubscribe();
    }

    protected abstract void Subscribe();
    protected abstract void Unsubscribe();   // Subscribe와 짝
    protected virtual void SyncState() { }
}
```

### 4. 툴팁 15종을 관리자 하나로

- 무기·속성·주사위·소모품·시너지·상태 효과·전투 로그 툴팁 등 15종이 공통 기반 클래스(`TooltipBase`)와 툴팁 관리자 하나를 쓴다. 각 툴팁은 내용 채우기만 맡는다.
- "한 번에 하나만", "같은 칸을 다시 누르면 닫기", 닫힘 조건(버튼 밖 클릭, 오른쪽 클릭, 기준 칸이 화면에서 사라짐, 뽑기 연출 시작)을 관리자가 한 곳에서 처리한다.

```csharp
// TooltipManager.cs (발췌)
public void ShowItemTooltip(ItemInstance item, RectTransform slot, SlotAddress source)
{
    if (activeTooltip != null && activeSource == slot) { Hide(); return; }   // 같은 칸 → 닫기
    Hide();                                                                    // 한 번에 하나만
    // ... 무기 종류에 맞는 prefab 고르기 (생략)
    var tooltip = Instantiate(basicWeaponTooltipPrefab, mainCanvas.transform);
    tooltip.Initialize();
    tooltip.Fill(item, slotIdx, source);
    PositionAndShow(tooltip, slot);
}

private void Update()
{
    // ... 버튼 밖 클릭·오른쪽 클릭이면 Hide() (생략)
    if (activeTooltip == null) return;
    if (!IsSourceVisible(activeSource)) Hide();   // 기준 칸이 꺼지거나 투명해지면 닫는다
}
```

### 5. 무기 스펙 미리 계산 + dirty 표시

- 무기 칸의 값(최종 피해·주사위 범위·치명 값·속성 배율)은 강화, 시너지, 전투 중 보너스·소모품, 상대 적의 속성에 따라 바뀐다. 칸마다 스펙을 미리 계산해 두고, 칸 표시·툴팁·전투 공격이 같은 스펙을 읽는다.
- 값을 바꾸는 효과는 `SetDirty()`로 표시만 하고, 필요한 때 `FlushIfDirty`로 한 번만 다시 계산한다. 강화처럼 한 칸만 바뀌면 그 칸만 계산한다. ([트러블슈팅 4](#4-명중-한-번에-무기-스펙을-두-번-다시-계산))

```csharp
// WeaponSpecService.cs (발췌)
public void SetDirty() => _dirty = true;

public void FlushIfDirty(InvalidationSource source)
{
    if (!_dirty) return;
    _dirty = false;
    Recalculate(source);
}

public void Recalculate(InvalidationSource source, int slotHint = -1)
{
    // ... 전투 여부, 소모품 보정, 적 속성 수집 (생략)
    if (source == InvalidationSource.Enhance && slotHint >= 0)
    {
        // 강화: 바뀐 칸 하나만 다시 계산
        specs[slotHint] = WeaponSpecCalculator.Compute(slotHint, inst, in itemMods, enemyElem, in usableMods, isBattle);
    }
    else
    {
        // 그 밖: 다섯 칸 모두 다시 계산
    }
    OnSpecsUpdated?.Invoke();
}
```

### 6. 이펙트: 아이템 ID만 넘기면 매핑이 정한다

- 공격하는 쪽은 아이템 ID만 넘긴다. 어떤 이펙트를 화면 어느 위치에 띄울지는 매핑 데이터와 위치마다 등록된 재생기가 정한다.
- 소모품 사용, 시너지 발동, 지속 피해, 가시 피해도 같은 길로 이펙트를 요청한다.

```csharp
// AnimationManager.cs (발췌)
private readonly Dictionary<AnimationSlot, AnimationEffectSpawner> spawners = new();

public void Register(AnimationEffectSpawner spawner)
{
    if (spawner == null) return;
    spawners[spawner.Slot] = spawner;                              // 위치마다 재생기 하나
}

public void Play(string itemId)
{
    var data = DataManager.Instance?.GetItemAnimation(itemId);    // 아이템 ID → 이펙트 데이터
    if (data == null) return;
    Play(data);
}
```

---

## 트러블슈팅

### 1. 전투를 강제로 끝낸 뒤 다음 전투가 예외 없이 멈춤

**상황**  
주사위가 굴러가는 중에 전투를 강제 종료하면, 다음 전투에서 플레이어 턴이 시작되지 않고 멈췄다. 콘솔에는 예외가 하나도 없었다.

**가설과 확인**  
예외 없이 멈췄으니 무언가를 끝없이 기다리고 있다고 보고, 주사위 컨트롤러에 진단 로그 14곳(플래그를 되돌리는 지점의 스택 트레이스 포함)을 넣어 상태 플래그가 언제 바뀌는지 추적했다.

**원인**
- 강제 종료가 `StopAllCoroutines`로 주사위 코루틴을 끊으면서 `isRolling = false`까지 가지 못했다. 다음 턴의 `while (IsRolling)`이 끝나지 않았다.
- 데미지 팝업 코루틴은 부모가 `SetActive(false)`로 꺼지면서 예외 없이 멈췄다. `WaitUntil(IsPopupQueueEmpty)`가 끝나지 않았다.

**해결**

```csharp
// 1) 강제 종료 때 플래그를 직접 내린다 — DiceController.cs
public void CancelRolling()
{
    StopAllCoroutines();
    isRolling = false;
}

// 2) 코루틴이 예외로 빠져나가도 플래그가 남지 않게 한다 — DiceController.cs
private IEnumerator ExecuteRolledCoroutine()
{
    isRolling = true;
    try
    {
        // 무기마다 공격하고 팝업이 끝나길 기다린다 (생략)
    }
    finally
    {
        isRolling = false;
    }
}

// 3) 기다리는 조건에 "전투가 끝났거나 결과가 났다"를 함께 건다 — BattleManager.cs
public IEnumerator WaitForPopupOrBattleEnd()
{
    while (!BattleAnimUtil.IsPopupQueueEmpty() && IsBattleActive && Result == BattleResult.None)
        yield return null;
}
```

**결과**  
강제 종료 뒤에도 다음 전투가 정상으로 시작된다. 같은 모양의 대기 3곳(주사위 1곳, 적 턴 2곳)을 헬퍼 하나로 바꿨고, 확인을 마친 진단 로그 14곳은 지웠다.

### 2. 자주 불리는 함수의 GC 할당 제거

**상황**  
2026년 8월 Profiler로 전투를 살펴본 뒤, 슬롯 변경·적 턴·공격처럼 자주 불리는 함수가 부를 때마다 컬렉션을 새로 만드는 곳을 정리했다.

**원인**

| 함수 | 불리는 때 | 부를 때마다 하던 일 |
|---|---|---|
| `SynergyController.Recalculate` | 슬롯이 바뀔 때마다 | Dictionary 1개 + 시너지 종류마다 HashSet + 표시용 Dictionary 1개를 새로 만듦 |
| `EnemyDiceCalculator.SelectAndRoll` | 적 턴마다 | 결과 List 2개를 새로 만들어 반환. 받는 쪽도 List 2개를 만들었다가 버림 |
| 봉인 대상 고르기 | 적이 봉인을 쓸 때 | 후보 List를 새로 만듦 |
| `GetBossOrder` · `IsStage2Plus` | 공격마다 (같은 코드가 3곳에 중복) | 보스 자리 배열을 Clone + Sort, LINQ `Min()` |

**해결**  
컬렉션을 멤버로 올려 `Clear()`로 재사용하고, 결과를 반환하는 대신 채울 리스트를 받게 바꿨다. 보스 자리는 맵을 만들 때 한 번 정렬해 두고 공용 메서드로 노출해 중복 3곳을 지웠다.

```diff
  // SynergyController.Recalculate
- var uniquePerTag = new Dictionary<SynergyType, HashSet<string>>();
+ foreach (var hs in _uniquePerTag.Values) hs.Clear();        // 멤버 재사용

  // EnemyDiceCalculator
- public static (List<int> indices, List<int> values) SelectAndRoll(List<DiceSO> dice, DiceRange range)
+ public static void SelectAndRoll(List<DiceSO> dice, DiceRange range, List<int> outIndices, List<int> outValues)

  // DiceController 등 3곳 → MapManager 한 곳
- var sorted = (int[])bossIndices.Clone();
- System.Array.Sort(sorted);
+ // MapManager.GenerateMap에서 한 번 정렬해 둔 _sortedBossIndices를 쓴다
```

**결과** (호출 1번당 GC 할당)

| 바꾼 곳 | 불리는 때 | 변경 전 | 변경 후 |
|---|---|---:|---:|
| 시너지 재계산 | 슬롯이 바뀔 때마다 | 1,096 B | 24 B |
| 적 주사위 고르기 | 적 턴마다 | 160 B | 0 B |
| 봉인 대상 고르기 | 적이 봉인을 쓸 때 | 56 B | 0 B |
| 보스 순서 + 2스테이지 판정 | 공격마다 | 120 B | 0 B |

- 남은 24 B는 `IReadOnlyList<ItemInstance>`를 `foreach`로 돌 때 열거자가 박싱되는 몫이다. `for`와 인덱서로 바꾸면 0 B가 된다(따로 측정). 다음 개선 후보로 남겨 두었다.
- 측정 방법: [`bench/GcAllocBench.cs`](bench/GcAllocBench.cs). 변경 전 코드(커밋 diff)와 변경 후 코드(현재)를 같은 입력(무기 4개·시너지 4종, 적 주사위 3개)으로 20만 번씩 부르고 `GC.GetAllocatedBytesForCurrentThread()`로 쟀다. Unity 6 에디터에 들어 있는 Mono 6.13.0으로 실행했다.

### 3. 전투 로그: 매번 생성·삭제 → 풀 → 정적 슬롯

**상황**  
전투 로그 한 줄마다 `Instantiate`/`Destroy`를 해서 전투마다 GC 스파이크가 생겼다.

**1차 해결 (5월 18일)**  
큐 기반 풀(처음 8개)로 바꿨다. 데미지 팝업도 플레이어용·적용 풀(4개·6개)로 나누고, 런타임에 추가된 적 이미지에 팝업이 가려지던 문제는 `SetAsLastSibling`으로 잡았다.

**2차 해결 (5월 19일)**  
화면에 보이는 로그는 최대 6줄이라, prefab에 슬롯 6개를 미리 두고 새 로그가 오면 내용만 다시 묶는(Bind) 방식으로 바꿨다. 인스펙터에서 슬롯 크기·위치를 바로 조정하려는 목적도 있었다.

```csharp
// BattleLogBinder.cs (발췌, null 검사 생략) — 슬롯 6개를 돌려 쓴다
private void HandleLog(BattleLogEntry entry)
{
    activeLogs.Add(entry);
    while (activeLogs.Count > slots.Count)
        activeLogs.RemoveAt(0);                    // 오래된 줄부터 밀어낸다

    for (int i = 0; i < slots.Count; i++)
    {
        var view = slots[i];
        if (i < activeLogs.Count) { view.Bind(activeLogs[i]); view.CanvasGroup.alpha = 1f; }
        else                      { view.Bind(null);          view.CanvasGroup.alpha = 0f; }
    }
}
```

**결과**  
전투 중에 로그 때문에 생기는 GameObject 생성·삭제가 0이 됐다.

### 4. 명중 한 번에 무기 스펙을 두 번 다시 계산

**상황**  
Holy 속성과 Saint 시너지가 같이 켜져 있으면, 명중 한 번에 무기 스펙 재계산과 UI 갱신이 두 번 연달아 돌았다.

**원인**  
두 효과가 각자 공격력 보너스를 올린 직후 바로 재계산을 불렀다. 이 보너스는 피해 계산 뒤에 쌓이므로 그 공격에는 영향이 없어서, 그 자리에서 계산할 필요가 없었다.

**해결**  
효과는 `SetDirty()`로 표시만 하고, 시너지 처리가 끝난 뒤 `FlushIfDirty`로 한 번만 계산한다. 강화는 바뀐 칸 하나만 다시 계산한다.

```csharp
// HolyAttributeEffect.cs · SaintSynergyEffect.cs — 표시만 한다
ctx.Attacker.battleDamageBonus += bonusAmount;
rm.WeaponSpecs.SetDirty();

// DiceController.cs — 시너지 처리가 끝난 뒤 한 번만 계산
RunManager.Instance?.WeaponSpecs.FlushIfDirty(InvalidationSource.SynergyTier);
```

**검토한 대안**  
라운드가 끝날 때 한 번만 계산하는 방법도 봤지만, 공격 직후 인벤토리에 쌓인 공격력이 바로 보여야 해서 공격마다 한 번 계산하는 쪽을 골랐다.

**결과**  
명중 1번당 재계산 2번 → 1번. 강화 때 다시 계산하는 칸 5개 → 1개.

---

## 설계 규칙

### 설계 원칙을 적용한 곳

| 원칙 | 적용한 곳 |
|---|---|
| 다형성 (전략 패턴) | 속성 효과 6종(`AttributeEffect`)과 시너지 적중 효과 6종(`SynergyAttrEffect`)은 효과마다 클래스 하나에 동작을 담는다. 아이템·시너지 데이터의 `[SerializeReference]` 필드에서, 직접 만든 인스펙터 드롭다운(`SubclassSelectorDrawer`)으로 효과 클래스를 고른다. 전투 코드는 데이터에 담긴 효과의 `Apply`·`Emit`을 불러 쓰고, 효과 동작을 바꿀 때는 그 클래스만 고친다. |
| 단일 책임 | 속성 효과 하나를 `Apply`(효과 적용) · `Emit`(팝업·이펙트 같은 연출) · `Describe`(툴팁 문구)로 나눴다. 툴팁·도감은 전투 없이 `Describe`만 부른다. 무기 스펙은 상태 모으기(`WeaponSpecService`)와 계산(`WeaponSpecCalculator.Compute`)을 나눴다. |
| 매개변수·콜백으로 의존 줄이기 | 보상 서비스(`RewardService`)는 맵·확률 설정을 매개변수로 받고, 골드·티켓 같은 지급은 콜백(`Action<int>` 등)으로 받아 관리자를 참조하지 않는다. 무기 스펙 계산(`WeaponSpecCalculator.Compute`)도 필요한 값을 모두 매개변수로 받는 정적 함수라 관리자 없이 돌아간다. |
| 옵저버 · 템플릿 메서드 | 런 관리자는 값이 바뀌면 이벤트 9개(`OnGoldChanged`, `OnSlotsChanged` 등)로 알린다. 화면 스크립트 32개는 `UIBinderBase`를 상속해, 켜질 때 구독하고 지금 값으로 한 번 그리며 꺼질 때 구독을 푸는 순서를 똑같이 따른다. 구독·해제는 추상 메서드 짝이라 상속하는 쪽이 둘 다 구현해야 한다. |
| 읽기 전용 구조체 | 효과에 넘기는 문맥(`AttrEffectContext`, `SynergyEffectContext`)과 결과(`EffectOutcome`)는 `readonly struct`이고 `in`으로 넘긴다. 공격마다 문맥·결과를 힙 객체로 만들지 않고, 넘길 때 복사하지도 않는다. |

```csharp
// AttributeEffect.cs (발췌) — 효과 하나를 세 가지 일로 나눈다
[Serializable]
public abstract class AttributeEffect
{
    public abstract EffectOutcome Apply(in AttrEffectContext ctx);                  // 효과 적용
    public abstract void Emit(in AttrEffectContext ctx, in EffectOutcome outcome);  // 연출
    public abstract (string main, string reinforced) Describe();                    // 툴팁 문구
}

// CombinedItemDataSO.cs — 인스펙터 드롭다운에서 효과 클래스를 고른다
[SerializeReference, SubclassSelector]
public AttributeEffect attrEffect;

// DiceController.cs (발췌) — 전투 코드는 데이터에 담긴 효과를 부른다
var attrOutcome = combo.attrEffect.Apply(in baseCtx);
combo.attrEffect.Emit(in baseCtx, in attrOutcome);

// RewardService.cs (발췌) — 지급할 곳은 콜백으로 받는다. 런 관리자를 참조하지 않는다
public void Grant(RewardTier tier, System.Action<int> addGold, System.Action<int> addGachaTickets,
    System.Action<int> increasePlayerMaxHp, System.Action<float> applyRareBoost, System.Action<float> applyEpicBoost)
{
    addGold(tier.gold);
    addGachaTickets(tier.gachaTickets);
    // ... 최대 체력·확률 보정 (생략)
}
```

적용 범위: 위 원칙은 표에 적은 곳에 적용했다. 효과 클래스 안이나 관리자끼리는 싱글톤(`RunManager.Instance` 등)으로 직접 찾는 곳이 많고, 속성 종류 자체를 늘리려면 보관함 칸·조합 레시피·화면을 함께 고쳐야 한다.

### 이름 규칙

클래스 이름의 접미사로 책임을 나눴다. 새 클래스를 만들 때 이 표에 맞는지 먼저 확인한다.

| 접미사 | 맡는 일 |
|---|---|
| View | prefab 자식 참조만 든다 (로직 없음) |
| UIBinder | 이벤트를 받아 UI에 반영 |
| Controller | 로직 위주 (연출이 섞여도 됨) |
| Sequence | 연출만 (게임 로직 없음) |
| Manager | 씬에 하나 (MonoSingleton). 일은 Service에 맡긴다 |
| Service | 게임 로직. MonoBehaviour를 상속하지 않는다 |
| State | 상태 머신 노드 (Enter · Update · Exit) |
| SO | ScriptableObject 설정 데이터 |
| Calculator | 정적 순수 함수 모음 |

### 커밋 기록

내 커밋 본문에는 `Why:`(이유)를, 다른 방법을 검토했으면 `Alternatives:`를 남기는 규칙으로 작업했다. 위 트러블슈팅도 이 기록에서 다시 꺼낸 것이다.

---

## 출시 준비

Steam(Windows) 상점 등록을 준비하며 최소·권장 사양을 실측으로 정했다.

| 항목 | 실측 |
|---|---|
| 배포 용량 | 305 MB |
| RAM 최대 | 683 MB (커밋) · 331 MB (작업 집합) |
| VRAM 최대 | 255 MB |
| CPU 최대 | 3.1% (12스레드 기준) |
| GPU (GTX 1050 Ti) | 평균 13% · 상위 5% 30% · 최대 39% |

측정 조건: 1080p Ultra, VSync 켬, 3분 36초 플레이.

---

## 연락처

- 메일: [bg94818@naver.com](mailto:bg94818@naver.com)

## 링크

- 구현 지도: <https://baedonggeun.github.io/dice-of-fate-portfolio/implementation-map.html>
- 플레이 영상: <https://youtu.be/d_l7lOozu9s> (53초)
- PDF 포트폴리오: <https://baedonggeun.github.io/dice-of-fate-portfolio/baedonggeun-portfolio.pdf>
- GC 할당 측정 코드: [`bench/GcAllocBench.cs`](bench/GcAllocBench.cs)
