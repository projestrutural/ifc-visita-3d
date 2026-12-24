#include "TourCena.h"

#include "Components/DirectionalLightComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/SkyLightComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/Texture2D.h"
#include "ImageUtils.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "ProceduralMeshComponent.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

#ifdef __EMSCRIPTEN__
#include <emscripten.h>
#include <emscripten/em_asm.h>
#endif

DEFINE_LOG_CATEGORY_STATIC(LogTour, Log, All);

// A página (web/cena.js) lê o IndexedDB e deixa tudo em globalThis.ifcTour. O jogo pode rodar em outra linha de execução, por isso MAIN_THREAD.
// No editor e no Windows, para testar, a cena vem de Saved/cena.ifct.
static int32 EstadoDaPagina()
{
#ifdef __EMSCRIPTEN__
	return MAIN_THREAD_EM_ASM_INT({ var t = globalThis.ifcTour; return !t || t.estado === "lendo" ? 0 : t.estado === "pronta" ? 1 : 2; });
#else
	return FPaths::FileExists(FPaths::ProjectSavedDir() / TEXT("cena.ifct")) ? 1 : 2;
#endif
}

static bool LerPagina(TArray<uint8>& Saida)
{
#ifdef __EMSCRIPTEN__
	const double Tamanho = MAIN_THREAD_EM_ASM_DOUBLE({ return globalThis.ifcTour.bytes.length; });
	if (Tamanho < 12 || Tamanho > MAX_int32) return false;
	Saida.SetNumUninitialized(static_cast<int32>(Tamanho));
	MAIN_THREAD_EM_ASM({ HEAPU8.set(globalThis.ifcTour.bytes, Number($0)); globalThis.ifcTour.bytes = null; }, Saida.GetData());
	return true;
#else
	return FFileHelper::LoadFileToArray(Saida, *(FPaths::ProjectSavedDir() / TEXT("cena.ifct")));
#endif
}

ATourCena::ATourCena()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Raiz"));

	Sol = CreateDefaultSubobject<UDirectionalLightComponent>(TEXT("Sol"));
	Sol->SetupAttachment(RootComponent);
	Sol->SetMobility(EComponentMobility::Movable);
	Sol->SetIntensity(8.f);
	Sol->bAtmosphereSunLight = true;
	Sol->DynamicShadowDistanceMovableLight = 6000.f;

	Atmosfera = CreateDefaultSubobject<USkyAtmosphereComponent>(TEXT("Atmosfera"));
	Atmosfera->SetupAttachment(RootComponent);

	Ceu = CreateDefaultSubobject<USkyLightComponent>(TEXT("Ceu"));
	Ceu->SetupAttachment(RootComponent);
	Ceu->SetMobility(EComponentMobility::Movable);
	Ceu->bRealTimeCapture = true;
	Ceu->SetIntensity(1.5f);
}

void ATourCena::Avisar(const FString& Texto, bool bErro) const
{
	UE_LOG(LogTour, Display, TEXT("%s"), *Texto);
#ifdef __EMSCRIPTEN__
	MAIN_THREAD_EM_ASM({ if (globalThis.ifcTour && globalThis.ifcTour.avisar) globalThis.ifcTour.avisar(UTF8ToString($0), !!$1); }, TCHAR_TO_UTF8(*Texto), bErro ? 1 : 0);
#endif
}

bool ATourCena::Abrir()
{
	if (!LerPagina(Bytes) || Bytes.Num() < 12 || FMemory::Memcmp(Bytes.GetData(), "IFCT", 4) != 0) return false;
	uint32 Formato = 0, Tamanho = 0;
	FMemory::Memcpy(&Formato, Bytes.GetData() + 4, 4);
	FMemory::Memcpy(&Tamanho, Bytes.GetData() + 8, 4);
	if (Formato != 1 || 12 + static_cast<int64>(Tamanho) > Bytes.Num()) return false;
	const FUTF8ToTCHAR Texto(reinterpret_cast<const ANSICHAR*>(Bytes.GetData() + 12), static_cast<int32>(Tamanho));
	const TSharedRef<TJsonReader<>> Leitor = TJsonReaderFactory<>::Create(FString::ConstructFromPtrSize(Texto.Get(), Texto.Length()));
	if (!FJsonSerializer::Deserialize(Leitor, Cabeca) || !Cabeca.IsValid()) return false;
	Base = 12 + static_cast<int64>(Tamanho);

	const TArray<TSharedPtr<FJsonValue>>& P = Cabeca->GetArrayField(TEXT("pes"));
	const TArray<TSharedPtr<FJsonValue>>& L = Cabeca->GetArrayField(TEXT("luz"));
	Pes = FVector(P[0]->AsNumber(), P[1]->AsNumber(), P[2]->AsNumber());
	Giro = Cabeca->GetNumberField(TEXT("giro"));
	Sol->SetWorldRotation(FVector(L[0]->AsNumber(), L[1]->AsNumber(), L[2]->AsNumber()).Rotation());
	if (Cabeca->GetBoolField(TEXT("noite"))) Sol->SetIntensity(0.3f);
	return true;
}

void ATourCena::CriarMateriais()
{
	UMaterialInterface* Solido = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Tour/M_Solido.M_Solido"));
	UMaterialInterface* Vidro = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Tour/M_Vidro.M_Vidro"));
	for (const TSharedPtr<FJsonValue>& V : Cabeca->GetArrayField(TEXT("materiais")))
	{
		const TSharedPtr<FJsonObject> M = V->AsObject();
		const TArray<TSharedPtr<FJsonValue>>& C = M->GetArrayField(TEXT("cor"));
		const double Opacidade = M->GetNumberField(TEXT("opacidade"));
		UMaterialInstanceDynamic* D = UMaterialInstanceDynamic::Create(Opacidade < 0.99 ? Vidro : Solido, this);
		D->SetVectorParameterValue(TEXT("Cor"), FLinearColor(C[0]->AsNumber(), C[1]->AsNumber(), C[2]->AsNumber()));
		D->SetScalarParameterValue(TEXT("Aspereza"), M->GetNumberField(TEXT("aspereza")));
		D->SetScalarParameterValue(TEXT("Metal"), M->GetNumberField(TEXT("metal")));
		D->SetScalarParameterValue(TEXT("Opacidade"), Opacidade);
		D->SetScalarParameterValue(TEXT("Pontos"), M->GetBoolField(TEXT("pontos")) ? 1.f : 0.f);
		const TArray<TSharedPtr<FJsonValue>>* Foto = nullptr;
		if (M->TryGetArrayField(TEXT("foto"), Foto) && Foto->Num() == 2)
		{
			const int64 De = Base + static_cast<int64>((*Foto)[0]->AsNumber()), Quanto = static_cast<int64>((*Foto)[1]->AsNumber());
			if (Quanto > 0 && De + Quanto <= Bytes.Num())
			{
				const TArray64<uint8> Jpeg(Bytes.GetData() + De, Quanto);
				if (UTexture2D* T = FImageUtils::ImportBufferAsTexture2D(Jpeg)) D->SetTextureParameterValue(TEXT("Foto"), T);
			}
		}
		Materiais.Add(D);
	}
}

void ATourCena::CriarMalha(int32 Qual)
{
	const TSharedPtr<FJsonObject> M = Cabeca->GetArrayField(TEXT("malhas"))[Qual]->AsObject();
	const int32 N = M->GetIntegerField(TEXT("v")), NI = M->GetIntegerField(TEXT("i"));
	const auto Em = [&](const TCHAR* Campo) { return Bytes.GetData() + Base + static_cast<int64>(M->GetNumberField(Campo)); };
	const float* P = reinterpret_cast<const float*>(Em(TEXT("p")));
	const int8* Q = reinterpret_cast<const int8*>(Em(TEXT("n")));
	const float* T = reinterpret_cast<const float*>(Em(TEXT("t")));
	const uint32* X = reinterpret_cast<const uint32*>(Em(TEXT("x")));
	const bool bCor = M->GetNumberField(TEXT("c")) > 0;
	const uint8* C = bCor ? Em(TEXT("c")) : nullptr;

	TArray<FVector> Pontos; Pontos.SetNumUninitialized(N);
	TArray<FVector> Normais; Normais.SetNumUninitialized(N);
	TArray<FVector2D> Fotos; Fotos.SetNumUninitialized(N);
	TArray<FColor> Cores; Cores.SetNumUninitialized(bCor ? N : 0);
	for (int32 I = 0; I < N; ++I)
	{
		Pontos[I] = FVector(P[I * 3], P[I * 3 + 1], P[I * 3 + 2]);
		Normais[I] = FVector(Q[I * 4], Q[I * 4 + 1], Q[I * 4 + 2]) / 127.0;
		Fotos[I] = FVector2D(T[I * 2], T[I * 2 + 1]);
		if (bCor) Cores[I] = FColor(C[I * 4], C[I * 4 + 1], C[I * 4 + 2], 255);
	}
	TArray<int32> Triangulos; Triangulos.SetNumUninitialized(NI);
	for (int32 I = 0; I < NI; ++I) Triangulos[I] = static_cast<int32>(X[I]);

	UProceduralMeshComponent* Malha = NewObject<UProceduralMeshComponent>(this);
	Malha->bUseAsyncCooking = true;
	Malha->SetMobility(EComponentMobility::Movable);
	Malha->SetupAttachment(RootComponent);
	Malha->RegisterComponent();
	Malha->CreateMeshSection(0, Pontos, Triangulos, Normais, Fotos, Cores, TArray<FProcMeshTangent>(), M->GetBoolField(TEXT("firme")));
	Malha->SetMaterial(0, Materiais[M->GetIntegerField(TEXT("m"))]);
	Malhas.Add(Malha);
}

void ATourCena::Tick(float Segundos)
{
	Super::Tick(Segundos);
	if (bPronta || bFalhou) return;
	if (!Cabeca.IsValid())
	{
		const int32 Estado = EstadoDaPagina();
		if (Estado == 0) return;
		if (Estado == 2 || !Abrir()) { bFalhou = true; Avisar(TEXT("Não encontrei a cena. Volte ao Tour virtual e abra o Unreal de novo."), true); return; }
		CriarMateriais();
		return;
	}
	const int32 Total = Cabeca->GetArrayField(TEXT("malhas")).Num();
	const double Ate = FPlatformTime::Seconds() + 0.02; // a página continua respondendo
	while (Proxima < Total && FPlatformTime::Seconds() < Ate) CriarMalha(Proxima++);
	if (Proxima < Total) { if (Proxima % 20 == 0) Avisar(FString::Printf(TEXT("Montando a cena… %d%%"), Proxima * 100 / Total)); return; }
	if (Bytes.Num()) { Bytes.Empty(); }
	// As superfícies de colisão são preparadas depois de criadas: espera o chão existir.
	Espera += Segundos;
	FHitResult Chao;
	const bool bChao = GetWorld()->LineTraceSingleByChannel(Chao, Pes + FVector(0, 0, 60), Pes - FVector(0, 0, 200), ECC_Visibility);
	if (bChao || Espera > 20.f) { bPronta = true; Avisar(TEXT("")); }
}
