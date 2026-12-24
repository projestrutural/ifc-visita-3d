#include "TourVisitante.h"

#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/InputComponent.h"
#include "Engine/World.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerController.h"
#include "TourCena.h"

ATourVisitante::ATourVisitante()
{
	PrimaryActorTick.bCanEverTick = true;
	GetCapsuleComponent()->InitCapsuleSize(25.f, 85.f);
	Camera = CreateDefaultSubobject<UCameraComponent>(TEXT("Olhos"));
	Camera->SetupAttachment(GetCapsuleComponent());
	Camera->SetRelativeLocation(FVector(0.f, 0.f, 77.f)); // olhos a 1,62 m, como no Tour virtual
	Camera->bUsePawnControlRotation = true;
	Camera->FieldOfView = 90.f;
	UCharacterMovementComponent* M = GetCharacterMovement();
	M->MaxWalkSpeed = 220.f;
	M->MaxStepHeight = 40.f;
	M->SetWalkableFloorAngle(50.f);
	M->GravityScale = 0.f; // até a cena existir
}

void ATourVisitante::BeginPlay()
{
	Super::BeginPlay();
	Cena = GetWorld()->SpawnActor<ATourCena>();
	SetActorEnableCollision(false);
}

void ATourVisitante::Tick(float Segundos)
{
	Super::Tick(Segundos);
	if (bEntrou || !Cena || !Cena->Pronta()) return;
	bEntrou = true;
	SetActorLocation(Cena->Pes + FVector(0, 0, 88.f));
	if (Controller) Controller->SetControlRotation(FRotator(0.f, Cena->Giro, 0.f));
	SetActorEnableCollision(true);
	GetCharacterMovement()->GravityScale = 1.f;
}

void ATourVisitante::SetupPlayerInputComponent(UInputComponent* Entrada)
{
	Super::SetupPlayerInputComponent(Entrada);
	Entrada->BindAxis(TEXT("Frente"), this, &ATourVisitante::Frente);
	Entrada->BindAxis(TEXT("Lado"), this, &ATourVisitante::Lado);
	Entrada->BindAxis(TEXT("Virar"), this, &APawn::AddControllerYawInput);
	Entrada->BindAxis(TEXT("Olhar"), this, &APawn::AddControllerPitchInput);
	Entrada->BindAxis(TEXT("VirarTecla"), this, &ATourVisitante::VirarTecla);
	Entrada->BindAction(TEXT("Correr"), IE_Pressed, this, &ATourVisitante::Correr);
	Entrada->BindAction(TEXT("Correr"), IE_Released, this, &ATourVisitante::Andar);
}

void ATourVisitante::Frente(float V) { if (bEntrou && V != 0.f) AddMovementInput(FRotator(0.f, GetControlRotation().Yaw, 0.f).Vector(), V); }
void ATourVisitante::Lado(float V) { if (bEntrou && V != 0.f) AddMovementInput(FRotationMatrix(FRotator(0.f, GetControlRotation().Yaw, 0.f)).GetUnitAxis(EAxis::Y), V); }
void ATourVisitante::VirarTecla(float V) { if (V != 0.f) AddControllerYawInput(V * 60.f * GetWorld()->GetDeltaSeconds()); }
void ATourVisitante::Correr() { GetCharacterMovement()->MaxWalkSpeed = 500.f; }
void ATourVisitante::Andar() { GetCharacterMovement()->MaxWalkSpeed = 220.f; }

ATourModo::ATourModo()
{
	DefaultPawnClass = ATourVisitante::StaticClass();
}
